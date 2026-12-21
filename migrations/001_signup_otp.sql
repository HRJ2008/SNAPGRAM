-- Run manually in the Supabase SQL editor. Never apply from the application.
create table public.libra_otp_verified (
  user_id uuid primary key references auth.users(id) on delete cascade,
  proof text not null check (length(proof) = 64)
);
alter table public.libra_otp_verified enable row level security;
revoke all on public.libra_otp_verified from anon, authenticated;
grant select, insert, update on public.libra_otp_verified to authenticated;
create policy libra_otp_select on public.libra_otp_verified for select to authenticated using (auth.uid() = user_id);
create policy libra_otp_insert on public.libra_otp_verified for insert to authenticated with check (auth.uid() = user_id);
create policy libra_otp_update on public.libra_otp_verified for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
