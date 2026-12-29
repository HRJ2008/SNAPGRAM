-- Apply after the numeric ID client is live. Existing threads are preserved.
-- The owner of start_chat_by_id can still call the internal UUID helper.
revoke execute on function public.start_chat(uuid) from public, anon, authenticated;
