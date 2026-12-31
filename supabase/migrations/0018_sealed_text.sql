-- Payloads are encrypted by the web client. Only public keys are registered here.
create table private.text_devices(
 session_id uuid primary key, user_id uuid not null references public.profiles on delete cascade,
 device_key text not null check(device_key ~ '^[A-Za-z0-9+/]{43}=$'), created_at timestamptz default now()
);
create index devices_for_recipient on private.text_devices(user_id);
revoke all on private.text_devices from public,anon,authenticated;
alter table public.messages add column envelope jsonb;
create function public.register_text_device(device_key text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_session() then raise exception 'Sign in again';end if;
 insert into private.text_devices(session_id,user_id,device_key)
 values((auth.jwt()->>'session_id')::uuid,auth.uid(),device_key)
 on conflict(session_id) do update set device_key=excluded.device_key where private.text_devices.user_id=auth.uid();
end $$;
create function public.text_recipients(target uuid) returns table(member uuid,label text,pub text)
language sql stable security definer set search_path='' as $$
 select distinct c.user_id,p.display_name,k.device_key
 from public.chat_members c join public.profiles p on p.id=c.user_id
 left join (select d.user_id,d.device_key from private.text_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    where s.not_after is null or s.not_after>now()) k on k.user_id=c.user_id
 where c.chat_id=target and private.active_session()
 and exists(select from public.chat_members where chat_id=target and user_id=auth.uid() and not hidden)
 and not exists(select from public.chat_members where chat_id=target and blocked)
 order by 1,3
$$;
create function public.send_sealed(target uuid, nonce uuid, packet jsonb) returns public.messages
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); msg public.messages; expected jsonb;
begin
 if nonce is null or packet is null or pg_column_size(packet)>196608 or jsonb_typeof(packet->'boxes') is distinct from 'object'
   or (packet->>'from') is null or not private.active_session() then raise exception 'Invalid packet' using errcode='22023';end if;
 select m.* into msg from public.messages m join public.chat_members c on m.chat_id=c.chat_id and c.user_id=me
  where m.sender_id=me and m.client_id=nonce and m.chat_id=target and m.id>c.cleared_through;
 if found then return msg;end if;
 if not exists(select from private.text_devices d where d.session_id=(auth.jwt()->>'session_id')::uuid and d.user_id=me and d.device_key=packet->>'from')
   then raise exception 'Unregistered device' using errcode='42501';end if;
 select jsonb_agg(pub order by pub) into expected from public.text_recipients(target);
 if expected is null or expected is distinct from
  (select jsonb_agg(key order by key) from jsonb_object_keys(packet->'boxes') as k(key))
  then raise exception 'Verify participant devices again' using errcode='22023';end if;
 insert into public.messages(chat_id,sender_id,client_id,body,envelope)
 values(target,me,nonce,'Encrypted text',packet) returning * into msg;
 return msg;
end $$;
create function private.protect_envelope() returns trigger language plpgsql set search_path='' as $$
begin
 if new.deleted_at is not null then new.envelope:=null;
 elsif old.envelope is not null and new.body<>old.body then raise exception 'Encrypted content cannot be edited';end if;
 return new;
end $$;
create trigger protect_envelope before update on public.messages for each row execute function private.protect_envelope();
revoke execute on function private.protect_envelope(),public.register_text_device(text),public.text_recipients(uuid),public.send_sealed(uuid,uuid,jsonb)
 from public,anon,authenticated;
grant execute on function public.register_text_device(text),public.text_recipients(uuid),public.send_sealed(uuid,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
