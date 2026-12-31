import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Direct chat membership, grants, unread state and profile isolation", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
create role authenticated;
create role anon;
create schema auth;
create schema realtime;
create table realtime.messages(extension text, topic text, payload jsonb, event text, private boolean);
alter table realtime.messages enable row level security;
grant usage on schema realtime to authenticated;
grant select on realtime.messages to authenticated;
create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;
create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
  insert into realtime.messages values ('broadcast',$3,$1,$2,$4)
$$;
create table auth.users(id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
grant usage on schema auth to authenticated,anon;
create publication supabase_realtime;
`);
  for (const name of [
    "0001_schema",
    "0002_indexes",
    "0003_row_level_security",
    "0004_realtime",
    "0005_storage",
    "0006_snapgram_ids",
    "0007_retire_uuid_chat",
  ]) {
    await db.exec(
      await readFile("supabase/migrations/" + name + ".sql", "utf8"),
    );
  }
  const sql = async (statement, args = []) =>
    (await db.query(statement, args)).rows;
  const [a, b, c, old1, old2] = (
    await sql(
      "insert into auth.users(raw_user_meta_data) values(null),(null),(null),(null),(null) returning id",
    )
  ).map((x) => x.id);
  async function login(id) {
    await db.exec("reset role; set role authenticated;");
    await sql("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  }
  await login(old1);
  await sql("select complete_profile('One','12345678')");
  await login(old2);
  await sql("select complete_profile('Two','98765432')");
  const [{ id: priorChat }] = await sql(
    "select start_chat_by_id('12345678') id",
  );
  await sql("insert into messages(chat_id,body) values($1,'previous')", [
    priorChat,
  ]);
  await db.exec("reset role");
  for (const file of [
    "0008_usernames",
    "0009_retire_numeric_ids",
    "0010_direct_calls",
    "0011_conversations",
    "0012_messaging",
  ])
    await db.exec(
      await readFile("supabase/migrations/" + file + ".sql", "utf8"),
    );
  await db.exec("set role anon");
  await assert.rejects(sql("select start_chat($1)", [a]), /permission denied/);
  for (const fn of [
    "find_user('User_001')",
    "claim_username('A','User_001')",
    "start_chat_by_id('User_001')",
    "signal_call(gen_random_uuid(),gen_random_uuid(),'end',false)",
    "manage_chats('{}','read_all')",
    "create_chat_group('Test','{}')",
    "report_chat(gen_random_uuid(),'Test')",
  ])
    await assert.rejects(sql("select * from " + fn), /permission denied/);
  const claim = (name, code) =>
    sql("select * from claim_username($1,$2)", [name, code]);
  const lookup = (code) => sql("select * from find_user($1)", [code]);
  const chat = (code) => sql("select start_chat_by_id($1) id", [code]);
  await login(old1);
  await claim("One", "FirstUser");
  assert.deepEqual(await lookup("98765432"), []);
  await login(old2);
  await claim("Two", "SecondUser");
  assert.equal((await chat("firstuser"))[0].id, priorChat);
  assert.equal((await sql("select body from messages"))[0].body, "previous");
  await login(b);
  await assert.rejects(
    sql("select complete_profile('B','99999999')"),
    /permission denied/,
  );
  const longId = "bee_2026" + "Z".repeat(24);
  await claim("Bee", longId);
  await login(a);
  assert.equal((await sql("select id from profiles")).length, 1);
  await assert.rejects(sql("select start_chat($1)", [b]), /permission denied/);
  assert.deepEqual(await lookup(longId), []);
  await assert.rejects(chat(longId), /Invalid/);
  for (const id of [
    "12345678",
    "9username",
    "_user_01",
    "abc_123",
    "user.123",
    "user-123",
    "u ser123",
    "यूज़रनाम",
    "a".repeat(33),
    null,
  ])
    await assert.rejects(claim("A", id), /Invalid/);
  await assert.rejects(claim("  ", "User_001"), /Invalid/);
  await assert.rejects(claim("A", longId.toUpperCase()), { code: "23505" });
  const [profile] = await claim("  A  ", "User_001");
  assert.equal(profile.snapgram_id, "User_001");
  assert.equal(profile.display_name, "A");
  await assert.rejects(claim("Again", "second_2"), /already set up/);
  await assert.rejects(
    sql("update profiles set snapgram_id='second_2'"),
    /permission denied/,
  );
  assert.deepEqual(await lookup("User_001"), []);
  assert.deepEqual(await lookup("bee_2026"), []);
  assert.deepEqual(await lookup(longId.toUpperCase()), [
    { display_name: "Bee", snapgram_id: longId },
  ]);
  await assert.rejects(chat("User_001"), /Invalid/);
  await assert.rejects(chat("99999999"), /Invalid/);
  const [{ id }] = await chat(longId.toLowerCase());
  const call = (action, sdp = null) =>
    sql("select signal_call($1,gen_random_uuid(),$2,true,$3)", [
      id,
      action,
      sdp,
    ]);
  await assert.rejects(call("unknown"), /Invalid/);
  await assert.rejects(call("answer", "invalid"), /Invalid/);
  await call("offer", "v=0");
  await assert.rejects(call("offer", "v=0"), /Wait/);
  await assert.rejects(
    sql("insert into realtime.messages(topic) values ('calls:test')"),
    /permission denied/,
  );
  await sql("select set_config('realtime.topic',$1,false)", ["calls:" + b]);
  assert.equal((await sql("select * from realtime.messages")).length, 0);
  const [{ id: mid }] = await sql(
    "insert into messages(chat_id,body) values($1,'hello') returning *",
    [id],
  );
  await assert.rejects(
    sql("insert into messages(chat_id,body,sender_id) values($1,'spoof',$2)", [
      id,
      b,
    ]),
    /permission denied/,
  );
  await assert.rejects(
    sql("insert into messages(chat_id,body) values($1,'   ')", [id]),
    /check constraint/,
  );
  await login(c);
  await assert.rejects(call("end"), /membership required/);
  assert.equal((await sql("select * from realtime.messages")).length, 0);
  for (const table of ["messages", "chats", "chat_members"])
    assert.equal((await sql("select * from " + table)).length, 0);
  await assert.rejects(
    sql("insert into messages(chat_id,body) values($1,'outsider')", [id]),
    /row-level security/,
  );
  await assert.rejects(
    sql("insert into chat_members(user_id,chat_id,peer_id) values($1,$2,$3)", [
      c,
      id,
      a,
    ]),
    /permission denied/,
  );
  await sql("select mark_read($1,$2)", [id, mid]);
  await login(b);
  const [ring] = await sql("select * from realtime.messages");
  assert.equal(ring.topic, "calls:" + b);
  assert.equal(ring.private, true);
  assert.equal(ring.payload.name, "A");
  assert.equal(ring.payload.chat, id);
  assert.equal((await chat("USER_001"))[0].id, id);
  assert.equal((await sql("select * from messages"))[0].sender_id, a);
  assert.equal((await sql("select * from profiles")).length, 2);
  assert.equal(
    (await sql("update profiles set about='test' returning id")).length,
    1,
  );
  assert.equal((await sql("select unread from chat_members"))[0].unread, true);
  await sql("select mark_read($1,$2)", [id, mid]);
  assert.equal((await sql("select unread from chat_members"))[0].unread, false);
  const manage = (action, target = id) =>
    sql("select manage_chats(array[$1::uuid],$2)", [target, action]);
  await sql(
    "insert into message_stars(message_id) values($1) on conflict(user_id,message_id) do nothing",
    [mid],
  );
  await sql("select report_chat($1,'spam')", [id]);
  await assert.rejects(
    sql("select * from private.chat_reports"),
    /permission denied/,
  );
  await manage("block");
  await login(a);
  assert.equal((await sql("select * from message_stars")).length, 0);
  await assert.rejects(call("offer", "v=0"), /unavailable/);
  await assert.rejects(
    sql("insert into messages(chat_id,body) values($1,'blocked')", [id]),
    /unavailable/,
  );
  await login(b);
  await manage("unblock");
  await manage("delete");
  assert.equal((await sql("select * from messages")).length, 0);
  assert.equal((await sql("select * from message_stars")).length, 0);
  await assert.rejects(
    sql("insert into message_stars(message_id) values($1)", [mid]),
    /row-level/,
  );
  await login(a);
  assert.equal((await sql("select * from messages")).length, 1);
  await sql("insert into messages(chat_id,body) values($1,'new')", [id]);
  const [{ id: second }] = await chat("FirstUser");
  const [{ gid }] = await sql(
    "select create_chat_group('Weekend',array[$1,$2]::uuid[]) gid",
    [id, second],
  );
  await sql("insert into messages(chat_id,body) values($1,'group')", [gid]);
  await login(c);
  assert.deepEqual(await sql("select * from group_contacts($1)", [gid]), []);
  await assert.rejects(
    sql("select report_chat($1,'spam')", [gid]),
    /membership/,
  );
  await assert.rejects(
    sql("select create_chat_group('Spam',array[$1,$2]::uuid[])", [id, second]),
    /unavailable/,
  );
  await login(b);
  assert.equal(
    (await sql("select * from group_contacts($1)", [gid])).length,
    3,
  );
  assert.deepEqual(await sql("select body from messages order by id"), [
    { body: "new" },
    { body: "group" },
  ]);
  await manage("read_all");
  assert.deepEqual(await sql("select * from chat_members where unread"), []);
  await manage("leave", gid);
  assert.deepEqual(await sql("select body from messages"), [{ body: "new" }]);
  const send = (room,nonce,parent=null) => sql("select * from send_message($1,'Test',$2,$3,false)",[room,nonce,parent]);
  const nonce=crypto.randomUUID();
  const [msg]=await send(id,nonce);
  assert.equal((await send(id,nonce))[0].id,msg.id);
  await assert.rejects(send(gid,crypto.randomUUID()),/row-level/);
  const modify=(action,content=null)=>sql("select * from change_message($1,$2,$3)",[msg.id,action,content]);
  assert.equal((await modify("edit","updated"))[0].body,"updated");
  await sql("select set_availability(true,true)");
  await sql("select typing_signal($1,true)",[id]);
  await login(c);
  assert.deepEqual(await sql("select * from availability"),[]);
  await assert.rejects(modify("react","👍"),/unavailable/);
  await login(a);
  assert.equal((await sql("select online from availability"))[0].online,true);
  await assert.rejects(modify("edit","not mine"),/allowed/);
  await assert.rejects(modify("delete"),/allowed/);
  await assert.rejects(send(gid,crypto.randomUUID(),msg.id),/unavailable/);
  assert.equal((await modify("react","👍"))[0].reactions[a],"👍");
  await sql("select confirm_delivery($1)",[JSON.stringify([{chat:id,mid:msg.id}])]);
  await sql("select mark_read($1,$2)",[id,msg.id]);
  assert.equal((await sql("select seen from chat_receipts where user_id=$1 and chat_id=$2",[a,id]))[0].seen,msg.id);
  assert.equal((await send(id,crypto.randomUUID(),msg.id))[0].reply_to,msg.id);
  await login(b);
  assert.equal((await modify("delete"))[0].body,"Message deleted");
  await assert.rejects(modify("edit","restore"),/unavailable/);
  const cid=crypto.randomUUID();
  await sql("select signal_call($1,$2,'offer',true,'v=0')",[id,cid]);
  await login(a);
  await sql("select signal_call($1,$2,'end',true)",[id,cid]);
  assert.equal((await sql("select outcome from call_history where id=$1",[cid]))[0].outcome,"missed");
  await login(c);
  assert.deepEqual(await sql("select * from call_history"),[]);
});
