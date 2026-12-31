// The PowerShell wrapper protects this process's output with Windows DPAPI.
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync, existsSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const tables = [
  "public.profiles",
  "public.chats",
  "public.messages",
  "public.chat_members",
  "public.chat_receipts",
  "public.message_stars",
  "public.call_history",
  "public.scheduled_messages",
  "private.chat_reports",
  "private.opened_media",
  "private.restrictions",
];
if (process.argv[2] === "snapshot") {
  if (process.stdout.isTTY) throw Error("Use backup-web.ps1");
  process.loadEnvFile(".env.local");
  const ref = process.env.VITE_SUPABASE_URL.match(
    /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/,
  )?.[1];
  if (!ref || !process.env.SUPABASE_ACCESS_TOKEN)
    throw Error("Missing credentials");
  // One consistent statement. Do not copy auth credentials, push secrets, or expired bodies.
  const query =
    "select jsonb_build_object(" +
    tables
      .map(
        (name) =>
          "'" +
          name +
          "', (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from " +
          name +
          " t" +
          (name === "public.messages" ? " where expires_at is null" : "") +
          ")",
      )
      .join(",") +
    ") as snapshot";
  const res = await fetch(
    "https://api.supabase.com/v1/projects/" + ref + "/database/query",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, read_only: true }),
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!res.ok) throw Error("Snapshot query failed " + res.status);
  const [{ snapshot }] = await res.json();
  if (!tables.every((t) => Array.isArray(snapshot[t])))
    throw Error("Incomplete backup");
  process.stdout.write(
    gzipSync(JSON.stringify({ format: 1, at: new Date(), snapshot })).toString(
      "base64",
    ),
  );
} else if (process.argv[2] === "restore") {
  // Isolated recovery database, never overwrite the source. Recovered rows can be inspected with SQL.
  const dest = process.argv[3];
  if (dest && existsSync(dest))
    throw Error("Recovery destination already exists");
  const { snapshot, format } = JSON.parse(
    gunzipSync(Buffer.from(readFileSync(0, "utf8").trim(), "base64")),
  );
  if (format !== 1) throw Error("Unknown archive");
  const db = new PGlite(dest || "memory://");
  try {
    await db.exec("create schema private;begin");
    for (const table of tables) {
      if (!Array.isArray(snapshot[table])) throw Error("Missing table");
      await db.exec("create table " + table + " (record jsonb not null)");
      await db.query(
        "insert into " + table + " select value from jsonb_array_elements($1)",
        [JSON.stringify(snapshot[table])],
      );
      const result = await db.query("select count(*) n from " + table);
      if (Number(result.rows[0].n) !== snapshot[table].length)
        throw Error("Restore mismatch");
    }
    const orphan = await db.query(
      "select 1 from messages m where not exists(select from chats c where c.record->>'id'=m.record->>'chat_id') limit 1",
    );
    if (orphan.rows.length) throw Error("Inconsistent messages");
    await db.exec("commit");
    console.log("Recovered and verified " + tables.length + " datasets");
  } finally {
    await db.close();
  }
} else throw Error("Use backup-web.ps1");
