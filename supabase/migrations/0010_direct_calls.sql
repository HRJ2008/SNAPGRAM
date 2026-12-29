-- A user subscribes once per signed-in session. Clients cannot publish to
-- private topics directly. The RPC derives both identities from membership.
create policy receive_own_calls on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'calls:' || (select auth.uid())::text);

create table private.call_limits (
  caller uuid primary key references public.profiles(id) on delete cascade,
  last_ring timestamptz not null
);
revoke all on private.call_limits from public, anon, authenticated;

create function public.signal_call(
  target_chat uuid, call_id uuid, action text, video boolean, sdp text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  recipient uuid;
  caller_name text;
  username text;
begin
  if call_id is null or action is null or video is null
     or action not in ('offer','answer','decline','busy','end')
     or (action in ('offer','answer') and
        (sdp is null or octet_length(sdp) > 65536 or left(sdp,3) <> 'v=0'))
     or (action not in ('offer','answer') and sdp is not null) then
    raise exception 'Invalid call signal' using errcode = '22023';
  end if;
  select m.peer_id, p.display_name, p.snapgram_id
    into recipient, caller_name, username
    from public.chat_members m join public.profiles p on p.id=m.user_id
    where m.chat_id=target_chat and m.user_id=me;
  if recipient is null then
    raise exception 'Chat membership required' using errcode = '42501';
  end if;
  if action='offer' then
    insert into private.call_limits(caller,last_ring) values(me,now())
      on conflict(caller) do update set last_ring=now()
      where private.call_limits.last_ring < now() - interval '4 seconds';
    if not found then
      raise exception 'Wait before calling again' using errcode = 'P0001';
    end if;
  end if;
  perform realtime.send(jsonb_build_object(
    'chat',target_chat,'call',call_id,'action',action,'video',video,
    'sdp',sdp,'name',caller_name,'username',username,'sent',extract(epoch from now())
  ), 'signal', 'calls:' || recipient::text, true);
  -- Dismiss a ringing invitation on the recipient's other tabs.
  if action in ('answer','decline') then
    perform realtime.send(jsonb_build_object(
      'chat',target_chat,'call',call_id,'action','dismiss'
    ), 'signal', 'calls:' || me::text, true);
  end if;
end $$;
revoke execute on function public.signal_call(uuid,uuid,text,boolean,text) from public,anon;
grant execute on function public.signal_call(uuid,uuid,text,boolean,text) to authenticated;
