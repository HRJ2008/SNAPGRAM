-- Keep existing direct pairs unique. A group has no direct pair.
alter table public.chats alter column person_a drop not null, alter column person_b drop not null,
  add constraint chat_pair_complete check ((person_a is null) = (person_b is null)) not valid;
alter table public.chat_members
  add column group_name text,
  add column muted boolean not null default false,
  add column blocked boolean not null default false,
  add column hidden boolean not null default false,
  add column cleared_through bigint not null default 0;

create table public.message_stars (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  message_id bigint not null references public.messages on delete cascade,
  primary key(user_id, message_id)
);
create index stars_by_message on public.message_stars(message_id);
alter table public.message_stars enable row level security;
revoke all on public.message_stars from public, anon, authenticated;
grant select, delete on public.message_stars to authenticated;
grant insert(message_id) on public.message_stars to authenticated;
create policy own_stars on public.message_stars for all to authenticated
  using (user_id=(select auth.uid()))
  with check (user_id=(select auth.uid()) and exists
    (select 1 from public.messages where id=message_id));

create table private.chat_reports (
  reporter uuid not null references public.profiles on delete cascade,
  chat_id uuid not null references public.chats on delete cascade,
  reason text not null check (length(btrim(reason)) between 1 and 1000),
  reported_at timestamptz not null default now(),
  primary key(reporter, chat_id)
);
revoke all on private.chat_reports from public, anon, authenticated;

create function public.report_chat(target uuid, reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from public.chat_members where chat_id=target and user_id=auth.uid()) then
    raise exception 'Chat membership required';
  end if;
  insert into private.chat_reports values (auth.uid(),target,btrim(reason),now())
    on conflict (reporter,chat_id) do update set reason=excluded.reason,reported_at=now();
end $$;

create function public.create_chat_group(title text, contacts uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  members uuid[];
  target uuid;
begin
  if me is null or title is null or length(btrim(title)) not between 1 and 60
     or contacts is null or cardinality(contacts) not between 2 and 31 then
    raise exception 'Choose a name and 2 to 31 contacts';
  end if;
  select array_agg(distinct peer_id) into members from public.chat_members
    where user_id=me and chat_id=any(contacts) and group_name is null and not hidden;
  if cardinality(members) is distinct from cardinality(contacts) then
    raise exception 'Contacts unavailable';
  end if;
  members := array_append(members,me);
  if exists (select 1 from public.chat_members where user_id=any(members)
      and peer_id=any(members) and blocked) then
    raise exception 'Contacts unavailable';
  end if;
  insert into public.chats(person_a,person_b) values(null,null) returning id into target;
  -- Group titles live on the inbox rows. No additional profile visibility is granted.
  insert into public.chat_members(chat_id,user_id,peer_id,group_name)
    select target,member,member,btrim(title) from unnest(members) as member;
  return target;
end $$;

create function public.group_contacts(target uuid)
returns table(id uuid, display_name text) language sql stable security definer set search_path='' as $$
  select p.id,p.display_name from public.chat_members m join public.profiles p on p.id=m.user_id
  where m.chat_id=target and m.group_name is not null and exists (
    select 1 from public.chat_members where chat_id=target and user_id=auth.uid())
  order by p.display_name
$$;

create function public.manage_chats(targets uuid[], action text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or action is null then raise exception 'Authentication required'; end if;
  if action='read_all' then
    update public.chat_members set unread=false where user_id=me and unread;
    return;
  end if;
  if targets is null or cardinality(targets) not between 1 and 100 then raise exception 'Invalid selection'; end if;
  if action in ('mute','unmute') then
    update public.chat_members set muted=(action='mute') where user_id=me and chat_id=any(targets);
  elsif action in ('block','unblock') then
    update public.chat_members set blocked=(action='block')
      where user_id=me and chat_id=any(targets) and group_name is null;
  elsif action='read' then
    update public.chat_members set unread=false where user_id=me and chat_id=any(targets) and unread;
  elsif action='delete' then
    update public.chat_members set hidden=true, unread=false,
      cleared_through=greatest(cleared_through,last_message_id), last_message_id=null
      where user_id=me and chat_id=any(targets);
    delete from public.message_stars s using public.messages msg
      where s.user_id=me and s.message_id=msg.id and msg.chat_id=any(targets);
  elsif action='reopen' then
    update public.chat_members set hidden=false,activity=nextval('private.activity_seq')
      where user_id=me and chat_id=any(targets) and hidden;
  elsif action='leave' then
    delete from public.message_stars s using public.messages msg, public.chat_members m
      where s.user_id=me and s.message_id=msg.id and msg.chat_id=m.chat_id
      and m.user_id=me and m.group_name is not null and m.chat_id=any(targets);
    delete from public.chat_members where user_id=me and chat_id=any(targets) and group_name is not null;
  else raise exception 'Unknown action';
  end if;
end $$;

create or replace function private.update_inbox() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  update public.chat_members set last_message_id=new.id, hidden=false,
    activity=nextval('private.activity_seq'), unread=(user_id<>new.sender_id)
    where chat_id=new.chat_id and cleared_through<new.id and (last_message_id is null or last_message_id<new.id);
  return new;
end $$;

alter policy member_history on public.messages using (exists (
  select 1 from public.chat_members m where m.user_id=(select auth.uid())
    and m.chat_id=messages.chat_id and messages.id>m.cleared_through));

create function private.check_chat_block() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  if exists (select 1 from public.chat_members where chat_id=new.chat_id and blocked) then
    raise exception 'Messaging unavailable' using errcode='42501';
  end if;
  return new;
end $$;
revoke execute on function private.check_chat_block() from public,anon,authenticated;
create trigger check_chat_block before insert on public.messages
  for each row execute function private.check_chat_block();

-- Keep the original signaling validation, rate limit and private broadcast.
alter function public.signal_call(uuid,uuid,text,boolean,text) set schema private;
revoke execute on function private.signal_call(uuid,uuid,text,boolean,text) from public,anon,authenticated;
create function public.signal_call(target_chat uuid,call_id uuid,action text,video boolean,sdp text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from public.chat_members where user_id=auth.uid()
    and chat_id=target_chat and group_name is null) then raise exception 'Chat membership required'; end if;
  if action<>'end' and exists (select 1 from public.chat_members where chat_id=target_chat
    and (blocked or (action='offer' and muted and user_id<>auth.uid()))) then
    raise exception 'Call unavailable' using errcode='42501';
  end if;
  perform private.signal_call(target_chat,call_id,action,video,sdp);
end $$;

revoke execute on function public.report_chat(uuid,text),public.create_chat_group(text,uuid[]),
  public.group_contacts(uuid),public.manage_chats(uuid[],text),public.signal_call(uuid,uuid,text,boolean,text)
  from public,anon;
grant execute on function public.report_chat(uuid,text),public.create_chat_group(text,uuid[]),
  public.group_contacts(uuid),public.manage_chats(uuid[],text),public.signal_call(uuid,uuid,text,boolean,text)
  to authenticated;
notify pgrst,'reload schema';
