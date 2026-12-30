import { useState, useEffect } from "react";
import {
  ArrowLeft,
  Search,
  UserRound,
  X,
  Phone,
  Video,
  Bell,
  BellOff,
  CheckSquare,
  Flag,
  Ban,
  Trash2,
  LogOut,
  Star,
  Copy,
} from "lucide-react";
import { groupContacts, starMessages } from "./actions";
import MoreActions from "./MoreActions";
import { useApp, Avatar, IconButton } from "../../ui";
import { db } from "../../lib/supabase";
import { sendText } from "../messages/messages";
import { useRealtimeMessages } from "../messages/useRealtimeMessages";
import MessageList from "../messages/MessageList";
import MessageComposer from "../messages/MessageComposer";
export default function ChatView({
  chat,
  exit,
  localSend,
  drafts,
  calls,
  cache,
  onChange,
}) {
  const { t, open } = useApp();
  const history = useRealtimeMessages(chat, cache);
  const [members, setMembers] = useState({});
  useEffect(() => {
    if (chat.group_name)
      cache
        .contacts(chat.chat_id, groupContacts)
        .then((rows) =>
          setMembers(
            Object.fromEntries(rows.map((m) => [m.id, m.display_name])),
          ),
        )
        .catch(() => {});
  }, [chat.chat_id]);
  const [checked, setChecked] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  function toggle(id) {
    setChecked((old) =>
      old.includes(id) ? old.filter((i) => i !== id) : [...old, id],
    );
  }
  async function selectedAction(star) {
    setBusy(true);
    try {
      if (star) await starMessages(checked);
      else
        await navigator.clipboard.writeText(
          history.list
            .filter((m) => checked.includes(m.id))
            .map((m) => m.body)
            .join("\n"),
        );
      setChecked(null);
      setFeedback(
        star
          ? t("Messages starred", "स्टार लगाया गया")
          : t("Copied", "कॉपी किया"),
      );
    } catch {
      setFeedback(t("Could not complete action.", "कार्रवाई पूरी नहीं हुई।"));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);
  const [search, setSearch] = useState(null);
  async function send(body) {
    if (db) history.append(await sendText(chat.chat_id, body));
    else localSend(body);
    setSearch(null);
  }
  return (
    <section className="chat">
      <header className="chat-head">
        <IconButton
          icon={ArrowLeft}
          label={t("Back to chats", "चैट सूची")}
          onClick={exit}
        />
        <button className="person" onClick={() => open("info")}>
          <Avatar name={chat.peer.icon || chat.peer.display_name} />
          <span className="cell">
            <strong>{chat.peer.display_name}</strong>
            {!db && <span>{t("No delivery", "मैसेज नहीं भेजे जाएँगे")}</span>}
          </span>
        </button>
        {db && !chat.blocked && !chat.group_name && (
          <>
            <IconButton
              icon={Phone}
              label={t("Voice call", "वॉइस कॉल")}
              onClick={() => calls.start(chat, false)}
            />
            <IconButton
              icon={Video}
              label={t("Video call", "वीडियो कॉल")}
              onClick={() => calls.start(chat, true)}
            />
          </>
        )}
        <IconButton
          icon={search === null ? Search : X}
          label={t("Search messages", "मैसेज खोजें")}
          onClick={() => setSearch(search === null ? "" : null)}
        />
        <MoreActions
          label={t("Chat options", "चैट के विकल्प")}
          items={[
            [
              UserRound,
              t("Contact info", "संपर्क की जानकारी"),
              () => open("info"),
            ],
            [Search, t("Search", "खोजें"), () => setSearch("")],
            [CheckSquare, t("Select messages", "मैसेज चुनें"), () => setChecked([])],
            [
              chat.muted ? Bell : BellOff,
              chat.muted
                ? t("Unmute notifications", "म्यूट हटाएँ")
                : t("Mute notifications", "नोटिफ़िकेशन म्यूट करें"),
              () => onChange(chat.muted ? "unmute" : "mute", [chat.chat_id]),
            ],
            [X, t("Close chat", "चैट बंद करें"), exit],
            [Flag, t("Report", "रिपोर्ट करें"), () => open("report")],
            chat.group_name
              ? [LogOut, t("Leave group", "ग्रुप छोड़ें"), () => open("leaveGroup")]
              : [
                  Ban,
                  chat.blocked
                    ? t("Unblock", "अनब्लॉक करें")
                    : t("Block", "ब्लॉक करें"),
                  () =>
                    chat.blocked
                      ? onChange("unblock", [chat.chat_id])
                      : open("block"),
                ],
            [Trash2, t("Delete chat", "चैट हटाएँ"), () => open("delete")],
          ]}
        />
      </header>
      {search !== null && (
        <input
          className="find"
          autoFocus
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("Search loaded messages", "लोड किए मैसेज खोजें")}
          aria-label={t("Search loaded messages", "लोड किए मैसेज खोजें")}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSearch(null);
          }}
        />
      )}
      <MessageList
        history={history}
        search={search}
        checked={checked}
        toggle={toggle}
        members={chat.group_name ? members : null}
      />
      {feedback && (
        <div className="toast" role="status">
          {feedback}
        </div>
      )}
      {checked ? (
        <div className="selection">
          <IconButton
            icon={X}
            label={t("Cancel selection", "चयन हटाएँ")}
            onClick={() => setChecked(null)}
          />
          <strong>{checked.length}</strong>
          <IconButton
            icon={Copy}
            label={t("Copy messages", "मैसेज कॉपी करें")}
            disabled={!checked.length || busy}
            onClick={() => selectedAction(false)}
          />
          {db && (
            <IconButton
              icon={Star}
              label={t("Star messages", "स्टार लगाएँ")}
              disabled={!checked.length || busy}
              onClick={() => selectedAction(true)}
            />
          )}
        </div>
      ) : chat.blocked ? (
        <button
          className="secondary"
          onClick={() => onChange("unblock", [chat.chat_id])}
        >
          {t("Unblock contact", "संपर्क अनब्लॉक करें")}
        </button>
      ) : (
        <MessageComposer
          key={chat.chat_id}
          id={chat.chat_id}
          send={send}
          drafts={drafts}
        />
      )}
    </section>
  );
}
