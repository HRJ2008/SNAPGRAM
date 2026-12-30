import { useEffect, useState } from "react";
import { StarOff } from "lucide-react";
import { useApp, Avatar, IconButton } from "../../ui";
import { db, query } from "../../lib/supabase";
import { starred, groupContacts } from "./actions";

function GroupForm({ chats, onGroup, more, paging, loadMore }) {
  const { t } = useApp();
  const [ids, setIds] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const contacts = chats.filter((c) => !c.group_name && !c.blocked);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const id = await query(
        db.rpc("create_chat_group", { title: title.trim(), contacts: ids }),
      );
      await onGroup(id);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label>
        {t("Group name", "ग्रुप का नाम")}
        <input
          required
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <p>
        {t(
          "Choose 2–31 contacts from your chats. Members can see each other’s display names and group messages.",
          "चैट से 2–31 संपर्क चुनें। सदस्य एक दूसरे के नाम और ग्रुप मैसेज देख सकते हैं।",
        )}
      </p>
      <div>
        {contacts.map((c) => (
          <button
            className="row"
            type="button"
            key={c.chat_id}
            aria-pressed={ids.includes(c.chat_id)}
            disabled={ids.length >= 31 && !ids.includes(c.chat_id)}
            onClick={() =>
              setIds(
                ids.includes(c.chat_id)
                  ? ids.filter((id) => id !== c.chat_id)
                  : [...ids, c.chat_id],
              )
            }
          >
            <span className="cell">
              <strong>{c.peer.display_name}</strong>
              <span>@{c.peer.snapgram_id}</span>
            </span>
            <span className="radio" />
          </button>
        ))}
      </div>
      {more && (
        <button
          className="link"
          type="button"
          disabled={paging}
          onClick={loadMore}
        >
          {t("Load more contacts", "और संपर्क लोड करें")}
        </button>
      )}
      {error && (
        <p role="alert">
          {t(
            "Could not create group. Check the contacts and try again.",
            "ग्रुप नहीं बना। संपर्क जाँचकर फिर कोशिश करें।",
          )}
        </p>
      )}
      <button
        className="primary"
        disabled={busy || ids.length < 2 || !title.trim()}
      >
        {t("Create group", "ग्रुप बनाएँ")} ({ids.length})
      </button>
    </form>
  );
}

function Stars({ chats }) {
  const { t, settings } = useApp();
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [cursor, setCursor] = useState(null);
  async function load() {
    setBusy(true);
    try {
      const page = await starred(cursor);
      setRows((old) => [...old, ...page]);
      setCursor(page.length === 30 ? page.at(-1).message_id : null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function remove(id) {
    try {
      await query(db.from("message_stars").delete().eq("message_id", id));
      setRows((old) => old.filter((row) => row.message_id !== id));
    } catch {
      setError(true);
    }
  }
  return (
    <div className="stack">
      {rows.map(({ message_id, message }) => (
        <div className="inline" key={message_id}>
          <div className="star-content">
            <strong>
              {
                chats.find((c) => c.chat_id === message.chat_id)?.peer
                  .display_name
              }
            </strong>
            <p>{message.body}</p>
            <small>
              {new Date(message.created_at).toLocaleString(settings.lang)}
            </small>
          </div>
          <IconButton
            icon={StarOff}
            label={t("Remove star", "स्टार हटाएँ")}
            onClick={() => remove(message_id)}
          />
        </div>
      ))}
      {!busy && !error && !rows.length && (
        <p>
          {t(
            "Select messages in a chat and tap the star to save them here.",
            "चैट में मैसेज चुनकर स्टार दबाएँ।",
          )}
        </p>
      )}
      {error && (
        <p role="alert">
          {t("Could not update starred messages.", "स्टार वाले मैसेज नहीं मिले।")}
        </p>
      )}
      {cursor && (
        <button className="link" disabled={busy} onClick={load}>
          {t("Show more", "और दिखाएँ")}
        </button>
      )}
    </div>
  );
}

export default function ConversationPanels(props) {
  const { page, chat, onChange } = props;
  const { t, close, back } = useApp();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [members, setMembers] = useState([]);
  useEffect(() => {
    if (page === "info" && chat?.group_name)
      props.cache
        .contacts(chat.chat_id, groupContacts)
        .then(setMembers)
        .catch(() => setError(true));
  }, [page, chat?.chat_id]);
  if (!db && ["stars", "group", "report"].includes(page))
    return (
      <p>{t("Sign in to use this feature.", "इस सुविधा के लिए साइन इन करें।")}</p>
    );
  if (page === "group") return <GroupForm {...props} />;
  if (page === "stars") return <Stars {...props} />;
  if (!chat) return null;
  if (page === "info" && chat.group_name)
    return (
      <div className="stack">
        <h3>{chat.group_name}</h3>
        {members.map((m) => (
          <div key={m.id} className="inline">
            <Avatar name={m.display_name} />
            {m.display_name}
          </div>
        ))}
        {error && (
          <p role="alert">{t("Couldn’t load members.", "सदस्य नहीं मिले।")}</p>
        )}
      </div>
    );
  if (sent)
    return (
      <p role="status">
        {t("Report submitted for review.", "रिपोर्ट समीक्षा के लिए भेजी गई।")}
      </p>
    );
  const prompts = {
    delete: [
      t(
        "Delete this chat and its history for you? This won’t delete anyone else’s copy.",
        "अपने लिए चैट और मैसेज हटाएँ? इससे दूसरों की कॉपी नहीं हटेगी।",
      ),
      t("Delete chat", "चैट हटाएँ"),
    ],
    block: [
      t(
        "Stop direct messages and calls with this contact? Shared groups won’t change.",
        "इस संपर्क से मैसेज और कॉल रोकें? साझा ग्रुप नहीं बदलेंगे।",
      ),
      t("Block", "ब्लॉक करें"),
    ],
    report: [
      t(
        "Describe the issue for the Snapgram team. Your account and this chat will be identified.",
        "Snapgram टीम को समस्या बताएँ। रिपोर्ट में आपके खाते और चैट की पहचान शामिल होगी।",
      ),
      t("Send report", "रिपोर्ट भेजें"),
    ],
    leaveGroup: [
      t(
        "Leave this group and lose access to its messages?",
        "ग्रुप छोड़ने के बाद उसके मैसेज नहीं दिखेंगे।",
      ),
      t("Leave group", "ग्रुप छोड़ें"),
    ],
  };
  if (!prompts[page]) return null;
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (page === "report") {
        await query(
          db.rpc("report_chat", {
            target: chat.chat_id,
            reason: e.currentTarget.elements.reason.value.trim(),
          }),
        );
        setSent(true);
      } else if (
        await onChange(page === "leaveGroup" ? "leave" : page, [chat.chat_id])
      )
        close();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <strong>{chat.peer.display_name}</strong>
      <p>{prompts[page][0]}</p>
      {page === "report" && (
        <textarea
          name="reason"
          rows={4}
          required
          maxLength={1000}
          aria-label={t("Reason", "कारण")}
        />
      )}
      {error && (
        <p role="alert">{t("Action failed. Try again.", "फिर कोशिश करें।")}</p>
      )}
      <button className="primary" disabled={busy}>
        {prompts[page][1]}
      </button>
      <button className="link" type="button" disabled={busy} onClick={back}>
        {t("Cancel", "रद्द करें")}
      </button>
    </form>
  );
}
