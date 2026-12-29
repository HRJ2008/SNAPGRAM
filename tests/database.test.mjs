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
  for (const file of ["0008_usernames", "0009_retire_numeric_ids"])
    await db.exec(
      await readFile("supabase/migrations/" + file + ".sql", "utf8"),
    );
  await db.exec("set role anon");
  await assert.rejects(sql("select start_chat($1)", [a]), /permission denied/);
  for (const fn of [
    "find_user('User_001')",
    "claim_username('A','User_001')",
    "start_chat_by_id('User_001')",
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
});
