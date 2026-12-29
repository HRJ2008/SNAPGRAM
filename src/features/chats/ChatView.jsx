import { useState } from "react";
import { ArrowLeft, Search, Info, X, Phone, Video } from "lucide-react";
import { useApp, Avatar, IconButton } from "../../ui";
import { db } from "../../lib/supabase";
import { sendText } from "../messages/messages";
import { useRealtimeMessages } from "../messages/useRealtimeMessages";
import MessageList from "../messages/MessageList";
import MessageComposer from "../messages/MessageComposer";
export default function ChatView({ chat, exit, localSend, drafts, calls }) {
  const { t, open } = useApp();
  const history = useRealtimeMessages(chat);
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
            {!db && (
              <span>{t("No delivery", "मैसेज नहीं भेजे जाएँगे")}</span>
            )}
          </span>
        </button>
        {db && <>
          <IconButton icon={Phone} label={t("Voice call", "वॉइस कॉल")}
            onClick={() => calls.start(chat, false)} />
          <IconButton icon={Video} label={t("Video call", "वीडियो कॉल")}
            onClick={() => calls.start(chat, true)} />
        </>}
        <IconButton
          icon={search === null ? Search : X}
          label={t("Search messages", "मैसेज खोजें")}
          onClick={() => setSearch(search === null ? "" : null)}
        />
        <IconButton
          icon={Info}
          label={t("Chat details", "चैट की जानकारी")}
          onClick={() => open("info")}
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
      <MessageList history={history} search={search} />
      <MessageComposer
        key={chat.chat_id}
        id={chat.chat_id}
        send={send}
        drafts={drafts}
      />
    </section>
  );
}
