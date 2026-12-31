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
  return [
    ...groups
      .flat()
      .reduce((map, m) => {
        if ((map.get(m.id)?.revision ?? 0) <= (m.revision ?? 0))
          map.set(m.id, m);
        return map;
      }, new Map())
      .values(),
  ].sort((a, b) => a.id - b.id);
}
export const changeMessage = (target, action, content = null) =>
  query(db.rpc("change_message", { target, action, content }));
