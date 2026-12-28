-- Subscribe to the signed-in user's inbox and to inserts in the active chat.
alter publication supabase_realtime add table public.chat_members, public.messages;
