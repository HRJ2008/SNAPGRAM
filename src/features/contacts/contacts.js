import { db, query } from "../../lib/supabase";
export const getProfile = (id) =>
  query(db.from("profiles").select("*").eq("id", id).maybeSingle());
export const updateProfile = (id, changes) =>
  query(db.from("profiles").update(changes).eq("id", id).select().single());
export const validId = (value) => /^[0-9]{8,32}$/.test(value);
export const completeProfile = (name, id) =>
  query(
    db.rpc("complete_profile", { chosen_name: name, chosen_id: id }).single(),
  );
export const findUser = (id) =>
  query(db.rpc("find_user", { target_id: id }).maybeSingle());
export const startChat = (id) =>
  query(db.rpc("start_chat_by_id", { target_id: id }));
