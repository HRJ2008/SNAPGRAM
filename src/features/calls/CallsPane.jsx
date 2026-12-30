import { useState } from "react";
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  Search,
  Video,
} from "lucide-react";
import { Avatar, IconButton, useApp } from "../../ui";
import { db } from "../../lib/supabase";

export default function CallsPane({
  calls,
  chats,
  back,
  more,
  paging,
  loadMore,
}) {
  const { t, settings } = useApp();
  const [filter, setFilter] = useState("");
  const term = filter.trim().replace(/^@/, "").toLowerCase();
  const matches = (name, username) =>
    [name, username].some((value) => value?.toLowerCase().includes(term));
  const contacts = chats.filter(
    ({ peer, group_name, blocked }) =>
      !group_name && !blocked && matches(peer.display_name, peer.snapgram_id),
  );
  const recent = calls.recent.filter((item) =>
    matches(item.name, item.username),
  );
  const voice = t("Voice call", "वॉइस कॉल");
  const video = t("Video call", "वीडियो कॉल");

  return (
    <>
      <div className="tools">
        <div className="inline">
          <IconButton
            icon={ArrowLeft}
            label={t("Back to chats", "चैट सूची")}
            onClick={back}
          />
          <h1>{t("Calls", "कॉल")}</h1>
        </div>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("Search by name or username", "नाम या यूज़रनेम खोजें")}
            aria-label={t("Search calls", "कॉल खोजें")}
          />
        </label>
      </div>
      <section className="chat-list call-list">
        {recent.length > 0 && (
          <>
            <h2>{t("Recent calls this session", "इस सत्र की हाल की कॉल")}</h2>
            {recent.map((item) => {
              const Direction = item.incoming ? ArrowDownLeft : ArrowUpRight;
              const direction = item.incoming
                ? t("Incoming", "इनकमिंग")
                : t("Outgoing", "आउटगोइंग");
              const chat = {
                chat_id: item.chat,
                peer: { display_name: item.name, snapgram_id: item.username },
              };
              return (
                <div className="call-row" key={item.call}>
                  <Avatar name={item.name} />
                  <span className="cell">
                    <strong>{item.name}</strong>
                    <span>
                      <Direction size={15} aria-label={direction} role="img" />
                      {new Date(item.at).toLocaleString(settings.lang, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  <IconButton
                    icon={item.video ? Video : Phone}
                    label={(item.video ? video : voice) + " · " + item.name}
                    onClick={() => calls.start(chat, item.video)}
                  />
                </div>
              );
            })}
          </>
        )}
        <h2>{t("Contacts", "संपर्क")}</h2>
        {!db && (
          <p>{t("Sign in to make calls.", "कॉल करने के लिए साइन इन करें।")}</p>
        )}
        {db && !contacts.length && (
          <p>
            {term
              ? t("No matching contacts", "कोई संपर्क नहीं मिला")
              : t(
                  "Start a chat to call someone.",
                  "कॉल करने के लिए पहले चैट शुरू करें।",
                )}
          </p>
        )}
        {db &&
          contacts.map((chat) => (
            <div className="call-row" key={chat.chat_id}>
              <Avatar name={chat.peer.display_name} />
              <span className="cell">
                <strong>{chat.peer.display_name}</strong>
                {chat.peer.snapgram_id && <span>@{chat.peer.snapgram_id}</span>}
              </span>
              <IconButton
                icon={Phone}
                label={voice + " · " + chat.peer.display_name}
                onClick={() => calls.start(chat, false)}
              />
              <IconButton
                icon={Video}
                label={video + " · " + chat.peer.display_name}
                onClick={() => calls.start(chat, true)}
              />
            </div>
          ))}
        {more && (
          <button className="secondary" disabled={paging} onClick={loadMore}>
            {t("Load more contacts", "और संपर्क लोड करें")}
          </button>
        )}
      </section>
    </>
  );
}
