-- The old client can still submit a numeric ID until the new client is live.
-- Keep existing IDs in place until their owners pick a username.
alter table public.profiles
  drop constraint snapgram_id_format,
  add constraint snapgram_id_format check (
    snapgram_id collate "C" ~ '^([A-Za-z][A-Za-z0-9_]{7,31}|[0-9]{8,32})$'
  );

-- Preserve the chosen spelling and use the same indexed expression for lookups.
create unique index profiles_username_key
  on public.profiles (lower(snapgram_id collate "C"));
alter table public.profiles drop constraint profiles_snapgram_id_key;

create function public.claim_username(chosen_name text, chosen_id text)
returns public.profiles language plpgsql security definer set search_path = '' as $$
declare
  result public.profiles;
begin
  if chosen_name is null or chosen_name !~ '[^[:space:]]'
     or length(btrim(chosen_name)) > 60
     or chosen_id is null or chosen_id collate "C" !~ '^[A-Za-z][A-Za-z0-9_]{7,31}$' then
    raise exception 'Invalid name or username' using errcode = '22023';
  end if;
  update public.profiles
    set display_name = btrim(chosen_name), snapgram_id = chosen_id
    where id = auth.uid() and (snapgram_id is null or snapgram_id ~ '^[0-9]')
    returning * into result;
  if not found then
    raise exception 'Profile unavailable or already set up';
  end if;
  return result;
end $$;
revoke execute on function public.claim_username(text,text) from public, anon;
grant execute on function public.claim_username(text,text) to authenticated;
