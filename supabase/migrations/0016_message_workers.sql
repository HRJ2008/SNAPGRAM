create extension if not exists pg_cron;
create extension if not exists pg_trgm with schema extensions;
create index history_text on public.messages using gin(body extensions.gin_trgm_ops) where deleted_at is null;

-- Expired, deleted and abandoned uploads are removed via the Storage API.
-- Allow 30 minutes beyond the maximum attachment registration window.
create function private.collect_chat_media() returns void language plpgsql security definer set search_path='' as $$
declare paths jsonb; cfg private.push_settings;
begin
  select * into cfg from private.push_settings where singleton;
  if not found or cfg.handler !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/snapgram-notify$' then return; end if;
  select jsonb_agg(name) into paths from (
    select obj.name from storage.objects obj where obj.bucket_id='chat-media'
    and obj.created_at<now()-interval '1 hour'
    and not exists(select from public.messages m where m.attachment ? 'path' and m.attachment->>'path'=obj.name)
    limit 500
  ) stale;
  if paths is not null then
    perform net.http_post(url:=replace(cfg.handler,'/snapgram-notify','/snapgram-media'),
      headers:=jsonb_build_object('Content-Type','application/json','x-snapgram-hook',cfg.token),
      body:=jsonb_build_object('cleanup',paths),timeout_milliseconds:=30000);
  end if;
end $$;
revoke execute on function private.collect_chat_media() from public,anon,authenticated;
select cron.schedule('snapgram-message-jobs','* * * * *','select private.run_message_jobs()');
select cron.schedule('snapgram-media-collection','17 * * * *','select private.collect_chat_media()');
notify pgrst,'reload schema';
