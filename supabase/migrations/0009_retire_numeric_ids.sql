-- Run once the username client is deployed. Preserve old profiles and threads.
revoke execute on function public.complete_profile(text,text) from public, anon, authenticated;

-- Enforce the new format on writes without changing existing rows. The next
-- profile setup replaces each legacy number with its owner's chosen username.
alter table public.profiles
  drop constraint snapgram_id_format,
  add constraint snapgram_id_format check (
    snapgram_id collate "C" ~ '^[A-Za-z][A-Za-z0-9_]{7,31}$'
  ) not valid;

create or replace function public.find_user(target_id text)
returns table(display_name text, snapgram_id text)
language sql stable security definer set search_path = '' as $$
  select p.display_name, p.snapgram_id
  from public.profiles p
  where target_id collate "C" ~ '^[A-Za-z][A-Za-z0-9_]{7,31}$'
    and lower(p.snapgram_id collate "C") = lower(target_id collate "C")
    and p.id <> auth.uid()
    and exists (select 1 from public.profiles me
                where me.id = auth.uid() and me.snapgram_id collate "C" ~ '^[A-Za-z]');
$$;

create or replace function public.start_chat_by_id(target_id text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  peer_id uuid;
begin
  select p.id into peer_id from public.profiles p
    where target_id collate "C" ~ '^[A-Za-z][A-Za-z0-9_]{7,31}$'
      and lower(p.snapgram_id collate "C") = lower(target_id collate "C")
      and exists (select 1 from public.profiles me
                  where me.id = auth.uid() and me.snapgram_id collate "C" ~ '^[A-Za-z]');
  if peer_id is null then
    raise exception 'Invalid username';
  end if;
  return public.start_chat(peer_id);
end $$;
