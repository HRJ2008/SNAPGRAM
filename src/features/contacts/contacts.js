import { db, query } from "../../lib/supabase";
export const getProfile = (id) =>
  query(db.from("profiles").select("*").eq("id", id).single());
export const updateProfile = (id, changes) =>
  query(db.from("profiles").update(changes).eq("id", id).select().single());
export const startChat = (peer) => query(db.rpc("start_chat", { peer }));
