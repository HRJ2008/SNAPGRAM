create extension if not exists pg_net;
create table private.push_settings (
  singleton boolean primary key default true check(singleton),
  handler text not null, token text not null, public_key text not null
);
create table private.web_push (
  endpoint text primary key, user_id uuid not null references public.profiles on delete cascade,
  subscription jsonb not null, updated_at timestamptz not null default now()
);
create index push_for_user on private.web_push(user_id,updated_at desc);
revoke all on private.push_settings,private.web_push from public,anon,authenticated;

create function public.push_key() returns text language sql stable security definer set search_path='' as $$
  select public_key from private.push_settings where singleton
$$;
create function public.register_push(device jsonb,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare url text:=device->>'endpoint';
begin
  if auth.uid() is null or url is null or length(url)>2048 or
     url !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])*push[.]apple[.]com|([a-z0-9-]+[.])*notify[.]windows[.]com)/[A-Za-z0-9_:.~/?&=%+-]+$'
     or length(device::text)>4096 then raise exception 'Invalid push endpoint'; end if;
  if enabled then
    if coalesce(device#>>'{keys,p256dh}','') !~ '^[A-Za-z0-9_-]{87}$' or
       coalesce(device#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'Invalid subscription'; end if;
    insert into private.web_push(endpoint,user_id,subscription) values(url,auth.uid(),device)
    on conflict(endpoint) do update set user_id=auth.uid(),subscription=device,updated_at=now();
    delete from private.web_push where endpoint in
      (select endpoint from private.web_push where user_id=auth.uid() order by updated_at desc offset 8);
  else
    delete from private.web_push where user_id=auth.uid() and endpoint=url;
  end if;
end $$;
create function private.send_alert() returns trigger language plpgsql security definer set search_path='' as $$
declare cfg private.push_settings; devices jsonb; target uuid; sender uuid; kind text;
begin
  if tg_table_name='messages' then
    sender:=new.sender_id; target:=new.chat_id; kind:='message';
  else
    sender:=new.caller; target:=new.chat_id; kind:='call';
  end if;
  select jsonb_agg(w.subscription) into devices from public.chat_members c join private.web_push w on w.user_id=c.user_id
    where c.chat_id=target and c.user_id<>sender and not c.muted and not c.blocked;
  if devices is null then return new; end if;
  select * into cfg from private.push_settings where singleton;
  if found then
    perform net.http_post(url:=cfg.handler,headers:=jsonb_build_object('Content-Type','application/json','x-snapgram-hook',cfg.token),
      body:=jsonb_build_object('kind',kind,'devices',devices),timeout_milliseconds:=12000);
  end if;
  return new;
exception when others then
  raise warning 'Notification dispatch failed: %',SQLSTATE;
  return new;
end $$;
create trigger alert_message after insert on public.messages for each row execute function private.send_alert();
create trigger alert_call after insert on public.call_history for each row execute function private.send_alert();

-- Recover a still-ringing offer when a notification opens a previously closed tab.
create function public.current_invite() returns jsonb language sql stable security definer set search_path='' as $$
  select r.payload from realtime.messages r join public.call_history h on h.id::text=r.payload->>'call'
    where h.recipient=auth.uid() and h.outcome='ringing' and h.started_at>now()-interval '40 seconds'
      and r.inserted_at>now()-interval '45 seconds' and r.topic='calls:'||auth.uid()::text
      and r.private and r.event='signal' and r.payload->>'action'='offer'
      and not exists(select 1 from public.chat_members c where c.chat_id=h.chat_id and c.blocked)
    order by h.started_at desc limit 1
$$;
revoke execute on function public.register_push(jsonb,boolean), public.push_key(), public.current_invite(),private.send_alert() from public,anon;
grant execute on function public.register_push(jsonb,boolean),public.push_key(),public.current_invite() to authenticated;
notify pgrst,'reload schema';
