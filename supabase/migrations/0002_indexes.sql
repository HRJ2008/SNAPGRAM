create index inbox_page on public.chat_members(user_id, activity desc);
create index member_lookup on public.chat_members(user_id, peer_id);
create index chat_inbox on public.chat_members(chat_id);
create index peer_inbox on public.chat_members(peer_id);
create index last_message on public.chat_members(last_message_id);
create index message_page on public.messages(chat_id, id desc);
create index sender_messages on public.messages(sender_id);
create index chats_b on public.chats(person_b);
