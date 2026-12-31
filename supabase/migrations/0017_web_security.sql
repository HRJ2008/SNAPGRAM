create table private.operators(user_id uuid primary key references public.profiles on delete cascade);
alter table private.chat_reports add column reviewed_at timestamptz,add column reviewed_by uuid references public.profiles on delete set null;
create index pending_reports on private.chat_reports(reported_at) where reviewed_at is null;
create table private.quotas(
 account uuid references public.profiles on delete cascade, action text, window_start timestamptz not null, uses integer not null,
 primary key(account,action)
);
revoke all on private.operators,private.quotas from anon,authenticated,public;
create function private.active_session() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.sessions s where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and (s.not_after is null or s.not_after>now()))
$$;
create function public.my_sessions() returns table(device text, started timestamptz, last_active timestamptz, current_device boolean)
 language sql stable security definer set search_path='' as $$
 select left(coalesce(user_agent,'Browser'),200),created_at,coalesce(refreshed_at,updated_at,created_at),id=(auth.jwt()->>'session_id')::uuid
 from auth.sessions where user_id=auth.uid() and private.active_session() and (not_after is null or not_after>now())
 order by created_at desc limit 100
$$;
create function public.is_operator() returns boolean language sql stable security definer set search_path='' as $$
 select private.active_session() and exists(select from private.operators where user_id=auth.uid())
$$;
create function public.moderation_queue() returns table(reporter uuid,chat_id uuid,reason text,reported_at timestamptz,subject text,direct boolean)
language sql stable security definer set search_path='' as $$
 select r.reporter,r.chat_id,r.reason,r.reported_at,coalesce(m.group_name,p.snapgram_id,'Removed conversation'),m.group_name is null and m.peer_id is not null
 from private.chat_reports r left join public.chat_members m on m.user_id=r.reporter and m.chat_id=r.chat_id
 left join public.profiles p on p.id=m.peer_id where public.is_operator() and r.reviewed_at is null order by r.reported_at limit 100
$$;
create function public.resolve_report(author uuid,target uuid,stamp timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_operator() then raise exception 'Operator only' using errcode='42501';end if;
 update private.chat_reports set reviewed_at=now(),reviewed_by=auth.uid()
 where reporter=author and chat_id=target and reported_at=stamp and reviewed_at is null;
end $$;
create function private.reopen_report() returns trigger language plpgsql set search_path='' as $$
begin new.reviewed_at:=null;new.reviewed_by:=null;return new;end $$;
create trigger reopen_report before update of reported_at on private.chat_reports for each row execute function private.reopen_report();

create table private.restrictions(
 user_id uuid primary key references public.profiles on delete cascade,
 until_at timestamptz not null, operator uuid references public.profiles on delete set null
);
revoke all on private.restrictions from public,anon,authenticated;
create function public.restrict_reported(author uuid,target uuid,stamp timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare subject_id uuid;
begin
 if not public.is_operator() then raise exception 'Operator only' using errcode='42501';end if;
 select c.peer_id into subject_id from private.chat_reports r join public.chat_members c on c.user_id=r.reporter and c.chat_id=r.chat_id
 where r.reporter=author and r.chat_id=target and r.reported_at=stamp and r.reviewed_at is null and c.group_name is null
 and c.peer_id<>auth.uid() and not exists(select from private.operators o where o.user_id=c.peer_id) for update of r;
 if subject_id is null then raise exception 'No direct contact';end if;
 insert into private.restrictions values(subject_id,now()+interval '24 hours',auth.uid())
 on conflict(user_id) do update set until_at=excluded.until_at,operator=excluded.operator;
 perform public.resolve_report(author,target,stamp);
end $$;
revoke execute on function public.restrict_reported(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.restrict_reported(uuid,uuid,timestamptz) to authenticated;
create function private.consume(account_id uuid,kind text,cap integer,span interval) returns void
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.restrictions where user_id=account_id and until_at>now())
 then raise exception 'Account restricted' using errcode='42501';end if;
 insert into private.quotas as q values(account_id,kind,now(),1)
 on conflict(account,action) do update set
  uses=case when q.window_start+span<=now() then 1 else q.uses+1 end,
  window_start=case when q.window_start+span<=now() then now() else q.window_start end
 where q.window_start+span<=now() or q.uses<cap;
 if not found then raise exception 'Slow down' using errcode='PT429';end if;
end $$;
create function private.limit_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if tg_table_name='messages' and tg_op='INSERT' then
   actor:=new.sender_id;
   perform private.consume(actor,'burst',15,interval '5 seconds');
   perform private.consume(actor,'send',90,interval '1 minute');
 elsif tg_table_name='messages' then
   if actor is not null then perform private.consume(actor,'change',100,interval '1 minute');end if;
 elsif tg_table_name='call_history' then perform private.consume(new.caller,'ring',6,interval '1 minute');
 elsif tg_table_name='chats' and actor is not null then
   perform private.consume(actor,'new_chat',12,interval '10 minutes');
 end if;
 return new;
end $$;
create trigger rate_messages after insert or update on public.messages for each row execute function private.limit_activity();
create trigger rate_calls after insert on public.call_history for each row execute function private.limit_activity();
create trigger rate_chats after insert on public.chats for each row execute function private.limit_activity();

-- Preserve account verification upstream and reject unconfirmed profiles at first claim.
create function private.verify_claim() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not exists(select from auth.users where id=new.id and email_confirmed_at is not null)
 then raise exception 'Confirm email before registration' using errcode='42501';end if;
 return new;
end $$;
create trigger verify_claim before update of snapgram_id on public.profiles for each row execute function private.verify_claim();

create index visible_inbox on public.chat_members(user_id,activity desc) where not hidden;
create index delivery_by_chat on public.chat_receipts(chat_id,user_id);
create index history_chat on public.call_history(chat_id);
create index reports_chat on private.chat_reports(chat_id);
create index scheduled_chat on public.scheduled_messages(chat_id);
create index device_owner on private.web_push(user_id,endpoint);
-- Associate subscriptions with a device session for remote sign-out.
alter table private.web_push add column device_session uuid;
create function private.bind_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.device_session:=(auth.jwt()->>'session_id')::uuid;
 return new;
end $$;
create trigger bind_push before insert or update of subscription on private.web_push for each row execute function private.bind_push();
create function public.remove_push_sessions(keep_current boolean) returns void language sql security definer set search_path='' as $$
 delete from private.web_push where user_id=auth.uid() and private.active_session()
 and (not keep_current or device_session is distinct from (auth.jwt()->>'session_id')::uuid)
$$;
revoke execute on function private.reopen_report(),private.bind_push(),private.active_session(),private.consume(uuid,text,integer,interval),
 private.limit_activity(),private.verify_claim(),public.my_sessions(),public.is_operator(),public.moderation_queue(),public.resolve_report(uuid,uuid,timestamptz),public.remove_push_sessions(boolean)
 from public,anon,authenticated;
grant execute on function public.my_sessions(),public.is_operator(),public.moderation_queue(),public.resolve_report(uuid,uuid,timestamptz),
 public.remove_push_sessions(boolean) to authenticated;
notify pgrst,'reload schema';
