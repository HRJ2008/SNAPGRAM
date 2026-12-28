alter table public.profiles enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;

revoke all on public.profiles,public.chats,public.chat_members,public.messages from public,anon,authenticated;
grant select on public.profiles,public.chats,public.chat_members,public.messages to authenticated;
grant update(display_name,about) on public.profiles to authenticated;
grant insert(chat_id,body) on public.messages to authenticated;

create policy own_membership on public.chat_members for select to authenticated
  using (user_id=(select auth.uid()));
create policy own_chats on public.chats for select to authenticated
  using (id in (select chat_id from public.chat_members where user_id=(select auth.uid())));
create policy visible_profiles on public.profiles for select to authenticated
  using (id=(select auth.uid()) or id in
    (select peer_id from public.chat_members where user_id=(select auth.uid())));
create policy edit_self on public.profiles for update to authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy member_history on public.messages for select to authenticated
  using (chat_id in (select chat_id from public.chat_members where user_id=(select auth.uid())));
create policy member_send on public.messages for insert to authenticated
  with check (sender_id=(select auth.uid()) and exists (
    select 1 from public.chat_members m where m.user_id=(select auth.uid()) and m.chat_id=messages.chat_id
  ));
revoke execute on function public.start_chat(uuid),public.mark_read(uuid,bigint) from public,anon;
grant execute on function public.start_chat(uuid),public.mark_read(uuid,bigint) to authenticated;
revoke execute on function private.add_profile(),private.update_inbox() from public,anon,authenticated;
