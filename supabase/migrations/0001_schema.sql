-- Direct conversations. Only controlled functions can add members or update inboxes.
create schema if not exists private;
revoke all on schema private from public;
create sequence private.activity_seq;
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default 'Snapgram' check (length(btrim(display_name)) between 1 and 60),
  about text not null default '' check (length(about) <= 160)
);
create function private.add_profile() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name) values
    (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'),60),''),'Snapgram'));
  return new;
end $$;
create trigger on_snapgram_signup after insert on auth.users
for each row execute function private.add_profile();
insert into public.profiles(id) select id from auth.users on conflict do nothing;

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  person_a uuid not null references public.profiles on delete cascade,
  person_b uuid not null references public.profiles on delete cascade,
  check (person_a < person_b),
  unique (person_a,person_b)
);
create table public.messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create table public.chat_members (
  user_id uuid not null references public.profiles on delete cascade,
  chat_id uuid not null references public.chats on delete cascade,
  peer_id uuid not null references public.profiles on delete cascade,
  activity bigint not null default nextval('private.activity_seq'),
  last_message_id bigint references public.messages on delete set null,
  unread boolean not null default false,
  primary key(user_id, chat_id)
);
create function private.update_inbox() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  update public.chat_members set last_message_id=new.id,
    activity=nextval('private.activity_seq'), unread=(user_id<>new.sender_id)
    where chat_id=new.chat_id and (last_message_id is null or last_message_id<new.id);
  return new;
end $$;
create trigger after_message after insert on public.messages
for each row execute function private.update_inbox();

create function public.start_chat(peer uuid) returns uuid language plpgsql
security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  if me is null or me=peer or not exists (select 1 from public.profiles where id=peer) then
    raise exception 'Invalid Snapgram ID';
  end if;
  insert into public.chats(person_a,person_b) values(least(me,peer), greatest(me,peer))
  on conflict(person_a,person_b) do nothing returning id into target;
  if target is null then
    select id into target from public.chats where person_a=least(me,peer) and person_b=greatest(me,peer);
  else
    insert into public.chat_members(user_id,chat_id,peer_id) values(me,target,peer),(peer,target,me);
  end if;
  return target;
end $$;
create function public.mark_read(target uuid, seen bigint) returns void language sql
security definer set search_path = '' as $$
  update public.chat_members set unread=false where user_id=auth.uid()
    and chat_id=target and last_message_id=seen and unread;
$$;
