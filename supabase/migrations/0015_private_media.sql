-- Upload only. Reads go through snapgram-media so view-once has no reusable object URL.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('chat-media','chat-media',false,26214400,array[
 'image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime',
 'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','application/pdf','text/plain','text/csv',
 'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
create policy upload_own_media on storage.objects for insert to authenticated with check (
  bucket_id='chat-media' and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}$'
  and split_part(name,'/',1)=(select auth.uid())::text
  and exists(select from public.chat_members where user_id=(select auth.uid()) and not blocked and not hidden
    and chat_id=split_part(name,'/',2)::uuid)
);
create unique index active_file on public.messages ((attachment->>'path')) where attachment ? 'path';
create table private.opened_media (
  message_id bigint references public.messages on delete cascade,
  viewer uuid references public.profiles on delete cascade,
  primary key(message_id,viewer)
);
revoke all on private.opened_media from public,authenticated,anon;

create function public.send_extra(target uuid, nonce uuid, extra jsonb, lifetime integer, content text default null, parent bigint default null)
returns public.messages language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid(); msg public.messages; label text; obj jsonb; file_path text;
  kind text:=extra->>'kind'; payload jsonb; once_only boolean:=coalesce((extra->>'once')::boolean,false);
  lat numeric; lng numeric; person public.profiles; filename text;
begin
  if nonce is null or lifetime is null or lifetime not in (0,60,3600,86400,604800)
    or not exists(select from public.chat_members where user_id=me and chat_id=target and not hidden)
    or exists(select from public.chat_members where chat_id=target and blocked)
    or length(extra::text)>2048 then raise exception 'Invalid message'; end if;
  select m.* into msg from public.messages m
    where m.sender_id=me and m.client_id=nonce and m.chat_id=target;
  if found then
    if msg.expires_at<=now() or exists(select from public.chat_members where user_id=me and chat_id=target and cleared_through>=msg.id)
      then raise exception 'Message unavailable'; end if;
    return msg;
  end if;
  if parent is not null and not exists(select from public.messages m join public.chat_members c on c.chat_id=m.chat_id
      where c.user_id=me and m.chat_id=target and m.id=parent and m.id>c.cleared_through
      and m.deleted_at is null and (m.expires_at is null or m.expires_at>now())) then raise exception 'Reply unavailable'; end if;
  if kind in ('photo','video','gif','voice','document') then
    file_path:=me::text||'/'||target::text||'/'||nonce::text;
    select metadata into obj from storage.objects where bucket_id='chat-media' and name=file_path
      and owner_id=me::text and created_at>now()-interval '30 minutes';
    if not found or obj->>'mimetype' is null or coalesce((obj->>'size')::bigint,0) not between 1 and 26214400
      or (once_only and kind not in ('photo','video','voice'))
      or not (case kind when 'photo' then obj->>'mimetype' in ('image/jpeg','image/png','image/webp')
        when 'video' then obj->>'mimetype' like 'video/%'
        when 'voice' then obj->>'mimetype' like 'audio/%'
        when 'gif' then obj->>'mimetype'='image/gif'
        else obj->>'mimetype' ~ '^(application/|text/)' end)
      then raise exception 'File unavailable'; end if;
    filename:=left(regexp_replace(coalesce(extra->>'name','file'),'[[:cntrl:]/\\]','','g'),160);
    payload:=jsonb_build_object('kind',kind,'path',file_path,'name',filename,'mime',obj->>'mimetype','size',obj->'size','once',once_only);
    label:=case when once_only then 'View once · ' else '' end||
      case kind when 'document' then 'Document · '||filename when 'voice' then 'Voice message' when 'gif' then 'GIF' else initcap(kind) end;
  elsif kind='location' then
    lat:=round((extra->>'lat')::numeric,6); lng:=round((extra->>'lng')::numeric,6);
    if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then raise exception 'Invalid location'; end if;
    payload:=jsonb_build_object('kind',kind,'lat',lat,'lng',lng);
    label:='Location · '||lat||', '||lng;
  elsif kind='contact' then
    select p.* into person from public.profiles p join public.chat_members c on c.peer_id=p.id
      where c.user_id=me and c.chat_id=(extra->>'contact')::uuid and not c.hidden and not c.blocked and c.group_name is null and p.snapgram_id is not null;
    if not found then raise exception 'Contact unavailable'; end if;
    label:=person.display_name||' · @'||person.snapgram_id;
    payload:=jsonb_build_object('kind',kind,'username',person.snapgram_id);
  elsif kind='sticker' and extra->>'value' in ('🥳','💚','🤩','👏','🫶','😂','🐼','🔥','🚀','🌻','🤗','💯') then
    label:=extra->>'value';
    payload:=jsonb_build_object('kind',kind,'value',label);
  elsif kind='text' and lifetime>0 then label:=btrim(content);
  else raise exception 'Invalid message'; end if;
  insert into public.messages(chat_id,sender_id,client_id,body,attachment,reply_to,expires_at)
    values(target,me,nonce,label,payload,parent,case when lifetime>0 then now()+make_interval(secs=>lifetime) end)
    returning * into msg;
  return msg;
end $$;

-- Only the Edge Function can request a path, after validating the caller with Auth.
create function public.claim_media(target bigint, viewer uuid)
returns text language plpgsql security definer set search_path='' as $$
declare msg public.messages;
begin
  select m.* into msg from public.messages m join public.chat_members c on c.chat_id=m.chat_id
    where c.user_id=viewer and m.id=target and m.id>c.cleared_through and not c.hidden and m.deleted_at is null
      and (m.expires_at is null or m.expires_at>now()) and m.attachment ? 'path';
  if not found then return null; end if;
  if (msg.attachment->>'once')::boolean then
    if msg.sender_id=viewer then return null; end if;
    insert into private.opened_media values(target,viewer) on conflict do nothing;
    if not found then return null; end if;
  end if;
  return msg.attachment->>'path';
end $$;
revoke execute on function public.send_extra(uuid,uuid,jsonb,integer,text,bigint),public.claim_media(bigint,uuid)
  from public,anon,authenticated;
grant execute on function public.send_extra(uuid,uuid,jsonb,integer,text,bigint) to authenticated;
grant execute on function public.claim_media(bigint,uuid) to service_role;
