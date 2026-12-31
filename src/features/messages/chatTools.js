import { db, query } from "../../lib/supabase.js";

export const mediaTypes = {
  photo: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4", "video/webm", "video/quicktime"],
  gif: ["image/gif"],
  voice: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"],
  document: [
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
};
const extensions = ["pdf", "txt", "csv", "doc", "docx", "xlsx", "pptx"];
export const maxBytes = 25 * 1024 * 1024;
export function validMedia(file, kind) {
  return (
    !!file &&
    file.size > 0 &&
    file.size <= maxBytes &&
    mediaTypes[kind]?.includes(file.type.split(";")[0])
  );
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function documentName(file) {
  const ext = extensions[mediaTypes.document.indexOf(file.mime)] || "bin";
  return (
    (file.name || "Document")
      .replace(/[\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g, "_")
      .replace(/\.[^.]+$/, "") +
    "." +
    ext
  );
}
export async function openMedia(message) {
  const blob = await query(
    db.functions.invoke("snapgram-media", { body: { target: message.id } }),
  );
  if (!(blob instanceof Blob) || !blob.size) throw Error("Unavailable");
  return blob.slice(0, blob.size, message.attachment.mime);
}
export async function sendExtra(
  chat,
  user,
  extra,
  file,
  lifetime,
  content,
  parent,
) {
  const nonce = crypto.randomUUID();
  if (file) {
    if (!validMedia(file, extra.kind)) throw Error("Invalid media");
    const mime = file.type.split(";")[0];
    const path = [user, chat, nonce].join("/");
    await query(
      db.storage
        .from("chat-media")
        .upload(path, file.slice(0, file.size, mime), {
          contentType: mime,
          cacheControl: "0",
          upsert: false,
        }),
    );
  }
  return query(
    db.rpc("send_extra", {
      target: chat,
      nonce,
      extra,
      lifetime,
      content: content ?? null,
      parent: parent ?? null,
    }),
  );
}
export const live = (m) =>
  !(m.deleted_at && m.body === "Message expired") &&
  (!m.expires_at || Date.parse(m.expires_at) > Date.now());
export const pinnedMessage = (id) =>
  query(
    db.from("messages").select("id,body,deleted_at").eq("id", id).maybeSingle(),
  );
export const schedule = (target, content, scheduled_for) =>
  query(
    db.rpc("schedule_text", {
      target,
      content,
      scheduled_for,
      nonce: crypto.randomUUID(),
    }),
  );
export const scheduled = (id) =>
  query(
    db.from("scheduled_messages").select("*").eq("chat_id", id).order("due_at"),
  );
export const cancelScheduled = (id) =>
  query(
    db.from("scheduled_messages").delete().eq("id", id).select("id").single(),
  );
export async function exportChat(chat, user, members, signal) {
  const chunks = ["Snapgram · " + chat.peer.display_name + "\n\n"];
  let after = 0,
    through = chat.last?.id;
  if (!through) return new Blob(chunks, { type: "text/plain;charset=utf-8" });
  while (after < through) {
    const page = await query(
      db
        .from("messages")
        .select("id,created_at,sender_id,body,attachment,expires_at,deleted_at")
        .eq("chat_id", chat.chat_id)
        .gt("id", after)
        .lte("id", through)
        .order("id")
        .limit(300)
        .abortSignal(signal),
    );
    if (!page.length) break;
    for (const m of page) {
      if (m.expires_at || m.deleted_at || m.attachment?.once) continue;
      const name =
        m.sender_id === user
          ? "You"
          : chat.group_name
            ? members[m.sender_id] || "Member"
            : chat.peer.display_name;
      chunks.push("[" + m.created_at + "] " + name + ": " + m.body + "\n");
    }
    const next = page.at(-1).id;
    if (next <= after) throw Error("Invalid page");
    after = next;
  }
  return new Blob(chunks, { type: "text/plain;charset=utf-8" });
}
