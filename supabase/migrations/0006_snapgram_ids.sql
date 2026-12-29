-- Keep the auth UUID for relationships. A null public ID means setup is pending.
alter table public.profiles
  add column snapgram_id text
    constraint snapgram_id_format check (snapgram_id ~ '^[0-9]{8,32}$'),
  add constraint profiles_snapgram_id_key unique (snapgram_id);

-- Clients can still edit their name and about, but only this function claims an ID.
create function public.complete_profile(chosen_name text, chosen_id text)
returns public.profiles language plpgsql security definer set search_path = '' as $$
declare
  result public.profiles;
begin
  if chosen_name is null or chosen_name !~ '[^[:space:]]'
     or length(btrim(chosen_name)) > 60
     or chosen_id is null or chosen_id !~ '^[0-9]{8,32}$' then
    raise exception 'Invalid name or Snapgram ID' using errcode = '22023';
  end if;
  update public.profiles
    set display_name = btrim(chosen_name), snapgram_id = chosen_id
    where id = auth.uid() and snapgram_id is null
    returning * into result;
  if not found then
    raise exception 'Profile unavailable or already set up';
  end if;
  return result;
end $$;

-- Exact lookup only, with no access to email, internal ID or profile bio.
create function public.find_user(target_id text)
returns table(display_name text, snapgram_id text)
language sql stable security definer set search_path = '' as $$
  select p.display_name, p.snapgram_id
  from public.profiles p
  where p.snapgram_id = target_id and p.id <> auth.uid()
    and exists (select 1 from public.profiles me
                where me.id = auth.uid() and me.snapgram_id is not null);
$$;

-- Reuse the original transaction and unique conversation pair constraint.
create function public.start_chat_by_id(target_id text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  peer_id uuid;
begin
  select p.id into peer_id from public.profiles p
    where p.snapgram_id = target_id
      and exists (select 1 from public.profiles me
                  where me.id = auth.uid() and me.snapgram_id is not null);
  if peer_id is null then
    raise exception 'Invalid Snapgram ID';
  end if;
  return public.start_chat(peer_id);
end $$;

revoke execute on function public.complete_profile(text,text), public.find_user(text),
  public.start_chat_by_id(text) from public, anon;
grant execute on function public.complete_profile(text,text), public.find_user(text),
  public.start_chat_by_id(text) to authenticated;
