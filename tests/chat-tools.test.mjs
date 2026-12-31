import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";

test("Private media, search, pinning, archive, expiry and scheduled delivery", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 create role authenticated; create role anon; create role service_role;
 create schema auth; create schema realtime; create schema storage; create schema net; create schema cron;
 create table auth.users(id uuid primary key default gen_random_uuid(),raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create table realtime.messages(extension text,topic text,payload jsonb,event text,private boolean, inserted_at timestamptz default now());
 create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$insert into realtime.messages values('broadcast',$3,$1,$2,$4)$$;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,metadata jsonb,owner_id text,created_at timestamptz default now());
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth,realtime to authenticated;
 grant insert on storage.objects to authenticated;
 create publication supabase_realtime;
 create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
 `);
  for (const path of (await readdir("supabase/migrations"))
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    const sql = await readFile("supabase/migrations/" + path, "utf8");
    await db.exec(
      sql
        .replace(/^create extension .*;$/gm, "")
        .replace(/^create index history_text .*;$/gm, ""),
    );
  }
  const q = async (s, p = []) => (await db.query(s, p)).rows;
  const login = async (id) => {
    await db.exec("reset role;set role authenticated");
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  };
  const admin = () => db.exec("reset role");
  const [a, b, c] = (
    await q(
      "insert into auth.users values(default),(default),(default) returning id",
    )
  ).map((x) => x.id);
  for (const [i, u] of [a, b, c].entries()) {
    await login(u);
    await q("select claim_username('Person',$1)", ["tester_0" + i]);
  }
  await login(a);
  const [{ chat }] = await q("select start_chat_by_id('tester_01') chat");
  const nonce = randomUUID(),
    path = [a, chat, nonce].join("/");
  const send = (data, ttl = 0, key = randomUUID()) =>
    q("select * from send_extra($1,$2,$3,$4,'temporary')", [
      chat,
      key,
      JSON.stringify(data),
      ttl,
    ]);
  await q(
    'insert into storage.objects values(\'chat-media\',$1,\'{"mimetype":"image/png","size":212}\',$2)',
    [path, a],
  );
  const [photo] = await send(
    { kind: "photo", once: true, name: "image.png" },
    0,
    nonce,
  );
  assert.equal((await send({ kind: "photo" }, 0, nonce))[0].id, photo.id);
  await assert.rejects(send({ kind: "photo" }), /File unavailable/);
  await assert.rejects(
    send({ kind: "location", lat: 91, lng: 0 }),
    /Invalid location/,
  );
  await send({ kind: "sticker", value: "🥳" });
  await send({ kind: "location", lat: 0, lng: 0 });
  await send({ kind: "contact", contact: chat });
  const claim = (user) =>
    q("select claim_media($1,$2) p", [photo.id, user]).then(
      (rows) => rows[0].p,
    );
  await assert.rejects(claim(b), /permission denied/);
  await admin();
  assert.equal(await claim(a), null);
  assert.equal(await claim(c), null);
  assert.equal(await claim(b), path);
  assert.equal(await claim(b), null);
  await login(c);
  await assert.rejects(send({ kind: "text" }, 60), /Invalid/);
  await assert.rejects(
    q("select chat_preference($1,'archive','true')", [chat]),
    /unavailable/,
  );
  await login(a);
  const [exp] = await send({ kind: "text" }, 60);
  await assert.rejects(
    q("select chat_preference($1,'pin',$2)", [chat, String(exp.id)]),
    /unavailable/,
  );
  const [{ id }] = await q(
    "insert into messages(chat_id,body) values($1,'Test 100%_') returning id",
    [chat],
  );
  for (const [key, val] of [
    ["pin", String(id)],
    ["archive", "true"],
    ["wallpaper", "lagoon"],
  ])
    await q("select chat_preference($1,$2,$3)", [chat, key, val]);
  assert.deepEqual(
    await q("select pinned_id,archived,wallpaper from chat_members"),
    [{ pinned_id: id, archived: true, wallpaper: "lagoon" }],
  );
  const find = () => q("select id from search_history($1,'100%_')", [chat]);
  assert.deepEqual(await find(), [{ id }]);
  await login(c);
  assert.deepEqual(await find(), []);
  await login(b);
  assert.equal(
    (await q("select archived from chat_members"))[0].archived,
    false,
  );
  const schedule = () =>
    q(
      "select schedule_text($1,'later',now()+interval '1 hour',gen_random_uuid())",
      [chat],
    );
  await schedule();
  await login(a);
  assert.deepEqual(await q("select * from scheduled_messages"), []);
  await admin();
  await db.exec(
    "update messages set expires_at=now()-interval '1 second' where expires_at is not null;update scheduled_messages set due_at=now()-interval '1 second'",
  );
  await login(b);
  assert.deepEqual(
    await q("select id from messages where body='temporary'"),
    [],
  );
  await admin();
  await db.exec(
    "select private.run_message_jobs();select private.run_message_jobs()",
  );
  assert.deepEqual(
    await q("select sender_id from messages where body='later'"),
    [{ sender_id: b }],
  );
  assert.equal(
    (await q("select body from messages where id=$1", [exp.id]))[0].body,
    "Message expired",
  );
  await login(b);
  await schedule();
  await login(a);
  await q("select manage_chats(array[$1::uuid],'block')", [chat]);
  await admin();
  await db.exec(
    "update scheduled_messages set due_at=now()-interval '1 second';select private.run_message_jobs()",
  );
  assert.equal(
    (await q("select failed from scheduled_messages"))[0].failed,
    true,
  );
});
