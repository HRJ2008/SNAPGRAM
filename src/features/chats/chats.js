import { db, query } from "../../lib/supabase.js";
export const pageSize = 40;
const fields =
  "chat_id, peer_id, archived, wallpaper, pinned_id, content_version, activity, unread, muted, blocked, hidden, cleared_through, group_name, peer:profiles!peer_id(snapgram_id,display_name,about), last:messages!last_message_id(id,body,created_at,sender_id,deleted_at,revision,expires_at)";
export async function inbox(before, chatId, after) {
  let req = db
    .from("chat_members")
    .select(fields)
    .order("activity", { ascending: false });
  if (before) req = req.lt("activity", before);
  if (Array.isArray(chatId))
    req = req.in("chat_id", chatId).eq("hidden", false);
  else if (chatId) req = req.eq("chat_id", chatId);
  else req = req.eq("hidden", false);
  if (after != null) req = req.gte("activity", after);
  return (await query(req.limit(pageSize))).map((row) =>
    row.group_name
      ? { ...row, peer: { display_name: row.group_name, icon: "👥" } }
      : row,
  );
}
// Pinned and favourite rows may come from beyond the current inbox page.
export function inboxCursor(rows) {
  return rows.findLast((row) => !row.supplemental)?.activity;
}
export function mergeChats(old, changes) {
  const index = new Map(old.map((c) => [c.chat_id, c]));
  for (const c of changes) {
    const current = index.get(c.chat_id);
    if (!current || current.activity < c.activity) index.set(c.chat_id, c);
    else if (
      current.activity === c.activity &&
      (c.content_version ?? 0) >= (current.content_version ?? 0)
    )
      index.set(c.chat_id, { ...c, unread: c.unread && current.unread });
  }
  return [...index.values()].sort((a, b) => b.activity - a.activity);
}
export function samples(t) {
  const profile = { display_name: t("You", "आप"), about: "" };
  const seed = [
    [
      t("Weekend plans", "वीकेंड की योजना"),
      "🌿",
      [
        t("How about a walk this weekend?", "इस वीकेंड घूमने चलें?"),
        t("I’m in! Let’s take the lakeside trail.", "हाँ! झील के रास्ते चलते हैं।"),
        t("Perfect. I’ll pack some snacks 🥪", "बढ़िया। मैं कुछ खाने को ले आऊँगा 🥪"),
        t("See you Saturday at 9?", "शनिवार को 9 बजे मिलें?"),
      ],
    ],
    [
      t("Design ideas", "डिज़ाइन के विचार"),
      "🎨",
      [
        t("Let’s try a softer green.", "हल्का हरा रंग आज़माते हैं।"),
        t("The new colors look great!", "नए रंग बहुत अच्छे लगे!"),
      ],
    ],
    [
      t("Book club", "बुक क्लब"),
      "📚",
      [t("Any ideas for our next read?", "अगली किताब के लिए कोई सुझाव?")],
    ],
    [
      t("Travel notes", "यात्रा के नोट्स"),
      "🏔️",
      [t("Pack a camera and a rain jacket.", "कैमरा और रेन जैकेट ले जाना है।")],
    ],
    [
      t("Recipe swap", "रेसिपी शेयर करें"),
      "🍋",
      [t("Add lemon just before serving 🍋", "परोसने से पहले नींबू डालें 🍋")],
    ],
  ];
  const chats = seed.map(([display_name, icon, texts], i) => {
    const messages = texts.map((body, j) => ({
      id: j + 1,
      body,
      sender_id: j === 1 || i === 3 ? "local" : null,
      created_at: new Date(
        Date.now() - (i * i * 95 + texts.length - j) * 60000,
      ).toISOString(),
    }));
    return {
      chat_id: String(i),
      peer: { display_name, icon },
      messages,
      last: messages.at(-1),
      unread: i === 1 || i === 2,
    };
  });
  return { profile, chats };
}
export function localSend(chats, id, text) {
  const current = chats.find((c) => c.chat_id === id);
  const message = {
    id: (current.last?.id || 0) + 1,
    body: text,
    created_at: new Date().toISOString(),
    sender_id: "local",
  };
  return [
    {
      ...current,
      last: message,
      messages: [...current.messages, message],
      unread: false,
    },
    ...chats.filter((c) => c !== current),
  ];
}
