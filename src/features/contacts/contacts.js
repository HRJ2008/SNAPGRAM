import { db, query } from "../../lib/supabase";
export const getProfile = (id) =>
  query(db.from("profiles").select("*").eq("id", id).maybeSingle());
export const updateProfile = (id, changes) =>
  query(db.from("profiles").update(changes).eq("id", id).select().single());
export const validUsername = (value) =>
  typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{7,31}$/.test(value);
export const searchUsername = (value) => value.trim().replace(/^@/, "");
export const usernameHint = (t) =>
  t(
    "Use 8–32 characters. Start with A–Z or a–z, then use letters, numbers or underscores (_).",
    "8 से 32 अक्षर रखें। शुरुआत A–Z या a–z से करें। फिर अंग्रेज़ी अक्षर, अंक या अंडरस्कोर (_) इस्तेमाल करें।",
  );
export const completeProfile = (name, id) =>
  query(
    db.rpc("claim_username", { chosen_name: name, chosen_id: id }).single(),
  );
export const findUser = (id) =>
  query(db.rpc("find_user", { target_id: id }).maybeSingle());
export const startChat = (id) =>
  query(db.rpc("start_chat_by_id", { target_id: id }));
