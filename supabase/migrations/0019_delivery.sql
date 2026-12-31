create table private.push_jobs(
 id bigint generated always as identity primary key,endpoint text not null references private.web_push(endpoint) on delete cascade,
 recipient uuid not null, chat_id uuid not null references public.chats on delete cascade,kind text not null,
 attempts integer not null default 0, due timestamptz not null default now(), expires timestamptz not null,
 request_id bigint, position integer
);
create index push_by_due on private.push_jobs(due);
create index push_by_endpoint on private.push_jobs(endpoint);
create index push_by_chat on private.push_jobs(chat_id);
create index push_by_request on private.push_jobs(request_id) where request_id is not null;
revoke all on private.push_jobs from public,anon,authenticated;

create function private.dispatch_push() returns void language plpgsql security definer set search_path='' as $$
declare cfg private.push_settings; ids bigint[]; devices jsonb; req bigint; category text;
begin
 select * into cfg from private.push_settings where singleton;
 if not found then return;end if;
 foreach category in array array['call','message'] loop
   for batch in 1..8 loop
     with locked as (
       select j.id,w.subscription from private.push_jobs j join private.web_push w on w.endpoint=j.endpoint and w.user_id=j.recipient
       join public.chat_members m on m.chat_id=j.chat_id and m.user_id=j.recipient
       where j.due<=now() and j.expires>now() and j.kind=category and j.request_id is null and not m.blocked and not m.muted
       order by j.due,j.id limit 16 for update of j skip locked
     ) select array_agg(id order by id),jsonb_agg(subscription order by id) into ids,devices from locked;
     exit when ids is null;
     select net.http_post(url:=cfg.handler,headers:=jsonb_build_object('Content-Type','application/json','x-snapgram-hook',cfg.token),
       body:=jsonb_build_object('kind',category,'devices',devices),timeout_milliseconds:=10000) into req;
     update private.push_jobs j set request_id=req,position=array_position(ids,id)-1,attempts=attempts+1,due=now()+interval '30 seconds'
       where id=any(ids);
   end loop;
 end loop;
end $$;

create or replace function private.send_alert() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid; category text;
begin
 if tg_table_name='messages' then who:=new.sender_id;category:='message';
 else who:=new.caller;category:='call';end if;
 insert into private.push_jobs(endpoint,recipient,chat_id,kind,expires)
 select w.endpoint,c.user_id,c.chat_id,category,now()+case when category='call' then interval '35 seconds' else interval '1 hour' end
 from public.chat_members c join private.web_push w on w.user_id=c.user_id
 where c.chat_id=new.chat_id and c.user_id<>who and not c.muted and not c.blocked;
 if found then
   begin perform private.dispatch_push();
   exception when others then raise warning 'Push queued: %',sqlstate;end;
 end if;
 return new;
end $$;
create function private.retry_push() returns void language plpgsql security definer set search_path='' as $$
declare item record;
begin
 for item in
  select j.*,case when r.status_code=200 then (r.content::jsonb->'statuses'->>j.position)::integer end as result
  from private.push_jobs j left join net._http_response r on r.id=j.request_id
  where j.request_id is not null and (r.id is not null or j.due<=now()) limit 1000 for update of j skip locked
 loop
   if item.result in (404,410) then
     delete from private.web_push where endpoint=item.endpoint and user_id=item.recipient;
   elsif item.result between 200 and 299 or item.attempts>=6 or (item.result between 400 and 499 and item.result not in (408,429)) then
     delete from private.push_jobs where id=item.id;
   else
     update private.push_jobs set request_id=null,due=now()+make_interval(secs=>least(300,2^attempts)) where id=item.id;
   end if;
 end loop;
 delete from private.push_jobs where expires<=now();
 perform private.dispatch_push();
end $$;
revoke execute on function private.dispatch_push(),private.retry_push() from public,anon,authenticated;
select cron.schedule('snapgram-push-retry','10 seconds','select private.retry_push()');

-- Broadcast identifiers only. RLS is checked on the batched fetch for every listener.
create policy receive_history on realtime.messages for select to authenticated using(
 extension='broadcast' and (select realtime.topic()) in
 (select 'history:'||chat_id::text from public.chat_members where user_id=(select auth.uid()))
);
create function private.emit_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send(jsonb_build_object('id',new.id),'changed','history:'||new.chat_id::text,true);
 return new;
end $$;
revoke execute on function private.emit_history() from public,anon,authenticated;
create trigger emit_history after insert or update on public.messages for each row execute function private.emit_history();

create or replace function public.change_message(target bigint, action text, content text default null)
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
  if action <> 'react' then
    update public.chat_members set content_version=content_version+1 where chat_id=msg.chat_id and cleared_through<target;
  end if;
  return msg;
end $$;
