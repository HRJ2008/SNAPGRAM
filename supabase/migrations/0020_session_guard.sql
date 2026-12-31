-- Immediately deny data-plane reads after sign-out, including still-unexpired access tokens.
grant execute on function private.active_session() to authenticated;
do $policy$
declare relation text;
begin
 foreach relation in array array['profiles','chats','chat_members','messages','message_stars','chat_receipts','availability','call_history','scheduled_messages'] loop
   execute format('create policy active_browser on public.%I as restrictive for all to authenticated using ((select private.active_session())) with check ((select private.active_session()))',relation);
 end loop;
end $policy$;

create function private.require_active_writer() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not private.active_session() then raise exception 'Session ended' using errcode='42501';end if;
 return new;
end $$;
revoke execute on function private.require_active_writer() from public,anon,authenticated;
create trigger check_send_session before insert or update on public.messages for each row execute function private.require_active_writer();
create trigger check_ring_session before insert or update on public.call_history for each row execute function private.require_active_writer();
create trigger check_schedule_session before insert on public.scheduled_messages for each row execute function private.require_active_writer();
create trigger check_chat_session before insert on public.chats for each row execute function private.require_active_writer();
create trigger check_push_session before insert or update on private.web_push for each row execute function private.require_active_writer();
-- Retire unused device entries after sessions end.
create function private.prune_devices() returns void language plpgsql security definer set search_path='' as $$
begin
 delete from private.text_devices d where not exists(select from auth.sessions s where s.id=d.session_id and s.user_id=d.user_id);
 delete from private.web_push w where device_session is not null and not exists(select from auth.sessions s where s.id=w.device_session and s.user_id=w.user_id);
 delete from private.quotas where window_start<now()-interval '2 days';
end $$;
revoke execute on function private.prune_devices() from public,anon,authenticated;
select cron.schedule('snapgram-prune-devices','42 2 * * *','select private.prune_devices()');
notify pgrst,'reload schema';
