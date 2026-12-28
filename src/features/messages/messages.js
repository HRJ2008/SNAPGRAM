import { db, query } from "../../lib/supabase.js";
export const historySize = 60;
export async function history(chatId, before) {
  let request = db
    .from("messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("id", { ascending: false })
    .limit(historySize);
  if (before) request = request.lt("id", before);
  return (await query(request)).reverse();
}
export function mergeMessages(...groups) {
  return [...new Map(groups.flat().map((m) => [m.id, m])).values()].sort(
    (a, b) => a.id - b.id,
  );
}
export const sendText = (chat_id, body) =>
  query(db.from("messages").insert({ chat_id, body }).select().single());
