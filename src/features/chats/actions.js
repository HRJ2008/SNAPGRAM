import { db, query } from "../../lib/supabase";

export function manage(targets, action) {
  return query(db.rpc("manage_chats", { targets, action }));
}

export async function starMessages(ids) {
  return query(
    db.from("message_stars").upsert(
      ids.map((message_id) => ({ message_id })),
      { onConflict: "user_id,message_id", ignoreDuplicates: true },
    ),
  );
}

export function starred(before) {
  let req = db
    .from("message_stars")
    .select("message_id, message:messages!inner(chat_id,body,created_at)")
    .order("message_id", { ascending: false })
    .limit(30);
  if (before) req = req.lt("message_id", before);
  return query(req);
}

export function groupContacts(id) {
  return query(db.rpc("group_contacts", { target: id }));
}
