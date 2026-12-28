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
  ]) {
    await db.exec(
      await readFile("supabase/migrations/" + name + ".sql", "utf8"),
    );
  }
  const sql = async (statement, args = []) =>
    (await db.query(statement, args)).rows;
  const [a, b, c] = (
    await sql(
      "insert into auth.users(raw_user_meta_data) values(null),(null),(null) returning id",
    )
  ).map((x) => x.id);
  async function login(id) {
    await db.exec("reset role; set role authenticated;");
    await sql("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  }
  await db.exec("set role anon");
  await assert.rejects(sql("select start_chat($1)", [a]), /permission denied/);
  await login(a);
  assert.equal((await sql("select id from profiles")).length, 1);
  await assert.rejects(sql("select start_chat($1)", [a]), /Invalid/);
  const [{ id }] = await sql("select start_chat($1) id", [b]);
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
  assert.equal((await sql("select start_chat($1) id", [a]))[0].id, id);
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
