import { openDB } from "idb";
let instance;
export function deviceDB() {
  return (instance ??= openDB("snapgram-device", 1, {
    upgrade(db) {
      const store = db.createObjectStore("outbox", {
        keyPath: ["sender_id", "client_id"],
      });
      store.createIndex("sender", "sender_id");
      db.createObjectStore("keys");
      db.createObjectStore("trusted");
    },
  }));
}
export async function records(user) {
  return (
    await (await deviceDB()).getAllFromIndex("outbox", "sender", user)
  ).sort((a, b) => a.created_at.localeCompare(b.created_at));
}
export async function updateQueue(user, action) {
  const tx = (await deviceDB()).transaction("outbox", "readwrite");
  const entries = await tx.store.index("sender").getAll(user);
  for (const entry of entries) {
    const value = action(entry);
    if (!value) await tx.store.delete([user, entry.client_id]);
    else if (value !== entry) await tx.store.put(value);
  }
  await tx.done;
}
export async function migrateQueue(user, legacy) {
  if (!Array.isArray(legacy) || !legacy.length) return;
  const tx = (await deviceDB()).transaction("outbox", "readwrite");
  for (const row of legacy) {
    if (
      row.sender_id === user &&
      row.client_id &&
      !(await tx.store.get([user, row.client_id]))
    )
      await tx.store.put(row);
  }
  await tx.done;
}
