-- A client nonce makes resending an offline item idempotent.
alter table public.messages add column client_id uuid,
  add column reply_to bigint, add column forwarded boolean not null default false,
  add column edited_at timestamptz, add column deleted_at timestamptz,
  add column reactions jsonb not null default '{}', add column revision integer not null default 0;
create unique index message_nonce on public.messages(sender_id,client_id) where client_id is not null;
alter table public.chat_members add column content_version bigint not null default 0;

create function public.send_message(target uuid, content text, nonce uuid, parent bigint default null, forwarded boolean default false)
returns public.messages language plpgsql security invoker set search_path='' as $$
declare result public.messages;
begin
  if nonce is null then raise exception 'Missing nonce'; end if;
  select * into result from public.messages where sender_id=auth.uid() and client_id=nonce;
  if found then return result; end if;
  insert into public.messages(chat_id,body,client_id,reply_to,forwarded)
    values(target,content,nonce,parent,forwarded)
    on conflict (sender_id,client_id) where client_id is not null do nothing returning * into result;
  if not found then
    select * into strict result from public.messages where sender_id=auth.uid() and client_id=nonce;
  end if;
  return result;
end $$;
grant insert(client_id,reply_to,forwarded) on public.messages to authenticated;
create policy valid_reply on public.messages as restrictive for insert to authenticated
  with check (reply_to is null or reply_to>0);
create function private.validate_reply() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.reply_to is not null and not exists(select 1 from public.messages
    where chat_id=new.chat_id and id=new.reply_to and deleted_at is null) then
    raise exception 'Original message unavailable';
  end if;
  return new;
end $$;
create trigger validate_reply before insert on public.messages for each row execute function private.validate_reply();

create function public.change_message(target bigint, action text, content text default null)
returns public.messages language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); msg public.messages;
begin
  select m.* into msg from public.messages m join public.chat_members c on c.chat_id=m.chat_id
    where c.user_id=me and m.id=target and m.id>c.cleared_through and m.deleted_at is null for update of m;
  if not found then raise exception 'Message unavailable'; end if;
  if action='delete' and msg.sender_id=me then
    update public.messages set body='Message deleted',deleted_at=now(),reactions='{}',reply_to=null,forwarded=false,revision=revision+1 where id=target returning * into msg;
    delete from public.message_stars where message_id=target;
  elsif exists(select 1 from public.chat_members where chat_id=msg.chat_id and blocked) then
    raise exception 'Chat unavailable';
  elsif action='edit' and msg.sender_id=me then
    update public.messages set body=btrim(content),edited_at=now(),revision=revision+1 where id=target returning * into msg;
  elsif action='react' and content in ('👍','❤️','😂','😮','😢','🙏','🔥','🎉') then
    update public.messages set reactions=case when reactions->>me::text=content then reactions-me::text
      else jsonb_set(reactions,array[me::text],to_jsonb(content)) end, revision=revision+1 where id=target returning * into msg;
  else raise exception 'Not allowed'; end if;
  update public.chat_members set content_version=content_version+1 where chat_id=msg.chat_id and cleared_through<target;
  return msg;
end $$;

create table public.chat_receipts (
  chat_id uuid not null, user_id uuid not null, delivered bigint not null, seen bigint not null,
  primary key(chat_id,user_id), foreign key(user_id,chat_id) references public.chat_members(user_id,chat_id) on delete cascade
);
alter table public.chat_receipts enable row level security;
revoke all on public.chat_receipts from public,anon,authenticated;
grant select on public.chat_receipts to authenticated;
create policy read_receipts on public.chat_receipts for select to authenticated using
  (exists(select 1 from public.chat_members c where c.chat_id=chat_receipts.chat_id and c.user_id=(select auth.uid())));
alter publication supabase_realtime add table public.chat_receipts;
create function public.confirm_delivery(items jsonb)
returns void language sql security definer set search_path='' as $$
  insert into public.chat_receipts as r(chat_id,user_id,delivered,seen)
  select c.chat_id,c.user_id,c.last_message_id,0 from public.chat_members c
    join (select * from jsonb_to_recordset(items) as i(chat uuid,mid bigint) limit 100) x
    on c.chat_id=x.chat and c.last_message_id=x.mid
    where c.user_id=auth.uid() and not c.hidden
  on conflict (chat_id,user_id) do update set delivered=excluded.delivered where r.delivered<excluded.delivered
$$;
create function private.note_read() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.chat_receipts as r values(new.chat_id,new.user_id,new.last_message_id,new.last_message_id)
    on conflict(chat_id,user_id) do update set delivered=greatest(r.delivered,excluded.delivered),seen=excluded.seen
    where r.seen<excluded.seen;
  return new;
end $$;
create trigger record_seen after update of unread,last_message_id on public.chat_members for each row
  when (not new.unread and new.last_message_id is not null and (old.unread or old.last_message_id is distinct from new.last_message_id))
  execute function private.note_read();

create table public.availability (
  user_id uuid primary key references public.profiles on delete cascade,
  visible boolean not null, online boolean not null, last_seen timestamptz
);
alter table public.availability enable row level security;
revoke all on public.availability from public,anon,authenticated;
grant select on public.availability to authenticated;
create function private.visible_contact(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.chat_members a join public.chat_members b on a.chat_id=b.chat_id
    where a.user_id=auth.uid() and a.peer_id=peer and b.user_id=peer and a.group_name is null
    and not a.blocked and not b.blocked)
$$;
grant execute on function private.visible_contact(uuid) to authenticated;
create policy contact_status on public.availability for select to authenticated
 using (user_id=(select auth.uid()) or private.visible_contact(user_id));
alter publication supabase_realtime add table public.availability;
create function public.set_availability(active boolean, share boolean default null)
returns public.availability language plpgsql security definer set search_path='' as $$
declare result public.availability;
begin
  insert into public.availability as a values(auth.uid(),coalesce(share,true),active and coalesce(share,true),
    case when coalesce(share,true) then now() end)
  on conflict(user_id) do update set visible=coalesce(share,a.visible),
    online=active and coalesce(share,a.visible),last_seen=case when coalesce(share,a.visible) then now() end
  returning * into result;
  return result;
end $$;

create policy receive_typing on realtime.messages for select to authenticated
  using (extension='broadcast' and (select realtime.topic()) in
    (select 'typing:'||chat_id::text from public.chat_members where user_id=(select auth.uid()) and not blocked));
create function public.typing_signal(target uuid, active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.chat_members where user_id=auth.uid() and chat_id=target)
    and not exists(select 1 from public.chat_members where chat_id=target and blocked) then
    perform realtime.send(jsonb_build_object('sender',auth.uid(),'active',active),'typing','typing:'||target::text,true);
  end if;
end $$;

create table public.call_history(
  id uuid primary key, chat_id uuid not null references public.chats on delete cascade,
  caller uuid not null references public.profiles on delete cascade,
  recipient uuid not null references public.profiles on delete cascade,
  video boolean not null, started_at timestamptz not null default now(),
  answered_at timestamptz, ended_at timestamptz, outcome text not null default 'ringing'
);
create index calls_from on public.call_history(caller,started_at desc);
create index calls_to on public.call_history(recipient,started_at desc);
alter table public.call_history enable row level security;
revoke all on public.call_history from public,anon,authenticated;
grant select on public.call_history to authenticated;
create policy participant_calls on public.call_history for select to authenticated
 using ((select auth.uid()) in (caller,recipient));
alter function public.signal_call(uuid,uuid,text,boolean,text) rename to checked_signal;
alter function public.checked_signal(uuid,uuid,text,boolean,text) set schema private;
revoke execute on function private.checked_signal(uuid,uuid,text,boolean,text) from public,anon,authenticated;
create function public.signal_call(target_chat uuid,call_id uuid,action text,video boolean,sdp text default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); peer uuid;
begin
  select peer_id into peer from public.chat_members where user_id=me and chat_id=target_chat and group_name is null;
  if peer is null then raise exception 'Chat membership required'; end if;
  if action='offer' then
    perform private.checked_signal(target_chat,call_id,action,video,sdp);
    insert into public.call_history(id,chat_id,caller,recipient,video) values(call_id,target_chat,me,peer,video);
  else
    perform private.checked_signal(target_chat,call_id,action,video,sdp);
    update public.call_history set
      outcome=case when action='answer' then 'answered' when action='end' then
        case when answered_at is null then 'missed' else 'answered' end else action end,
      answered_at=case when action='answer' then now() else answered_at end,
      ended_at=case when action<>'answer' then now() end
    where id=call_id and chat_id=target_chat and ended_at is null
      and (action='end' or (recipient=me and outcome='ringing' and started_at>now()-interval '45 seconds'));
    if not found then raise exception 'Call unavailable'; end if;
  end if;
end $$;

revoke execute on function private.note_read(),private.validate_reply(), public.send_message(uuid,text,uuid,bigint,boolean),
  public.change_message(bigint,text,text),public.confirm_delivery(jsonb),public.set_availability(boolean,boolean),
  public.typing_signal(uuid,boolean),public.signal_call(uuid,uuid,text,boolean,text) from public,anon;
grant execute on function public.send_message(uuid,text,uuid,bigint,boolean),
  public.change_message(bigint,text,text),public.confirm_delivery(jsonb),public.set_availability(boolean,boolean),
  public.typing_signal(uuid,boolean),public.signal_call(uuid,uuid,text,boolean,text) to authenticated;
notify pgrst,'reload schema';
