-- Chat preferences belong to one member. Expiry belongs to the message.
alter table public.chat_members add column archived boolean not null default false,
  add column wallpaper text not null default 'default', add column pinned_id bigint;
alter table public.messages add column attachment jsonb, add column expires_at timestamptz;
create index message_expiration on public.messages(expires_at) where expires_at is not null;
create index chat_pin on public.chat_members(pinned_id) where pinned_id is not null;

-- RLS hides expired content immediately, even if background maintenance is late.
create policy live_messages on public.messages as restrictive for select to authenticated
 using (expires_at is null or expires_at>now());

create function public.chat_preference(target uuid, setting text, choice text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if setting='pin' then
    if choice is not null and not exists (
      select 1 from public.messages m join public.chat_members c on c.chat_id=m.chat_id
      where m.id=choice::bigint and m.chat_id=target and c.user_id=me and m.id>c.cleared_through
      and m.deleted_at is null and m.expires_at is null and coalesce(m.attachment->>'once','false')<>'true')
    then raise exception 'Message unavailable'; end if;
    update public.chat_members set pinned_id=choice::bigint where user_id=me and chat_id=target;
  elsif setting='archive' and choice in ('true','false') then
    update public.chat_members set archived=choice::boolean where user_id=me and chat_id=target;
  elsif setting='wallpaper' and choice in ('default','lagoon','dusk','honey','plain') then
    update public.chat_members set wallpaper=choice where user_id=me and chat_id=target;
  else raise exception 'Invalid preference'; end if;
  if not found then raise exception 'Chat unavailable'; end if;
end $$;

create function public.search_history(target uuid, term text, older bigint default null)
returns setof public.messages language sql stable security invoker set search_path='' as $$
  select * from public.messages where chat_id=target and deleted_at is null
    and length(btrim(term)) between 1 and 200 and (older is null or id<older)
    and body ilike '%'||replace(replace(replace(btrim(term),'!','!!'),'%','!%'),'_','!_')||'%' escape '!'
    order by id desc limit 60
$$;

create table public.scheduled_messages(
  id uuid primary key, chat_id uuid not null, user_id uuid not null default auth.uid(),
  body text not null check(length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  due_at timestamptz not null, failed boolean not null default false,
  foreign key(user_id,chat_id) references public.chat_members(user_id,chat_id) on delete cascade
);
create index scheduled_due on public.scheduled_messages(due_at) where not failed;
create index scheduled_by_member on public.scheduled_messages(user_id,chat_id,due_at);
alter table public.scheduled_messages enable row level security;
revoke all on public.scheduled_messages from public,anon,authenticated;
grant select,delete on public.scheduled_messages to authenticated;
create policy own_schedule on public.scheduled_messages for all to authenticated using(user_id=(select auth.uid()));
create function public.schedule_text(target uuid, content text, scheduled_for timestamptz, nonce uuid)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if scheduled_for<=now() or scheduled_for>now()+interval '365 days'
     or not exists(select from public.chat_members where user_id=me and chat_id=target and not hidden)
     or exists(select from public.chat_members where chat_id=target and blocked)
     or (select count(*) from public.scheduled_messages where user_id=me)>=100
    then raise exception 'Schedule unavailable'; end if;
  insert into public.scheduled_messages(id,chat_id,user_id,body,due_at)
    values(nonce,target,me,btrim(content),scheduled_for);
end $$;

create function private.clear_chat_extras() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.hidden then new.pinned_id:=null; new.archived:=false; end if;
  delete from public.scheduled_messages where chat_id=new.chat_id and user_id=new.user_id;
  return new;
end $$;
create trigger clear_chat_extras before update of hidden,blocked on public.chat_members
 for each row when (new.hidden or new.blocked) execute function private.clear_chat_extras();

create function private.remove_extra() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.attachment:=null;
  new.expires_at:=null;
  update public.chat_members set pinned_id=null where pinned_id=new.id;
  return new;
end $$;
create trigger remove_extra before update of deleted_at on public.messages for each row
  when (new.deleted_at is not null) execute function private.remove_extra();

-- The legacy edit RPC must not change verified attachment labels or revive expired media.
create function private.guard_extra() returns trigger language plpgsql set search_path='' as $$
begin
  if old.attachment is not null and new.body is distinct from old.body or old.expires_at<=now()
    then raise exception 'Message unavailable'; end if;
  return new;
end $$;
create trigger guard_extra before update on public.messages for each row when(new.deleted_at is null)
  execute function private.guard_extra();

create function private.run_message_jobs() returns void language plpgsql security definer set search_path='' as $$
declare job public.scheduled_messages;
begin
  for job in select * from public.scheduled_messages where due_at<=now() and not failed
    order by due_at limit 200 for update skip locked
  loop
    begin
      if not exists(select from public.chat_members where user_id=job.user_id and chat_id=job.chat_id and not hidden)
        or exists(select from public.chat_members where chat_id=job.chat_id and blocked)
        then raise exception 'Unavailable'; end if;
      insert into public.messages(chat_id,sender_id,client_id,body)
        values(job.chat_id,job.user_id,job.id,job.body);
      delete from public.scheduled_messages where id=job.id;
    exception when others then
      update public.scheduled_messages set failed=true where id=job.id;
    end;
  end loop;
  with due as (
    select id from public.messages where expires_at<=now() order by expires_at limit 500 for update skip locked
  ), expired as (
    update public.messages m set body='Message expired',attachment=null,deleted_at=now(),revision=revision+1,
      reactions='{}',reply_to=null,forwarded=false from due where m.id=due.id returning m.id,m.chat_id
  ), stars as (
    delete from public.message_stars where message_id in (select id from expired)
  )
  update public.chat_members set content_version=content_version+1 where chat_id in (select chat_id from expired);
end $$;
revoke execute on function private.run_message_jobs(),private.clear_chat_extras(),private.remove_extra(),private.guard_extra(),
 public.chat_preference(uuid,text,text),public.search_history(uuid,text,bigint),public.schedule_text(uuid,text,timestamptz,uuid)
 from public,anon,authenticated;
grant execute on function public.chat_preference(uuid,text,text),public.search_history(uuid,text,bigint),
 public.schedule_text(uuid,text,timestamptz,uuid) to authenticated;
