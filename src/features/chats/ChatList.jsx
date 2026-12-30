import { useState, useEffect } from "react";
import {
  Settings,
  SquarePen,
  Search,
  Monitor,
  Phone,
  SunMoon,
  Headphones,
} from "lucide-react";
import { useApp, Brand, IconButton, Avatar } from "../../ui";
import { db } from "../../lib/supabase";
import { validUsername, searchUsername } from "../contacts/contacts";
import { IdSearch } from "../contacts/ContactList";
import MoreActions from "./MoreActions";
import CallsPane from "../calls/CallsPane";

export default function ChatList({
  profile,
  calls,
  chats,
  select,
  selected,
  more,
  paging,
  loadMore,
  loaded,
  create,
}) {
  const { open, t, settings } = useApp();
  const [filter, setFilter] = useState("");
  const [unread, setUnread] = useState(false);
  const [showCalls, setShowCalls] = useState(false);
  useEffect(() => {
    setShowCalls(false);
    if (selected && !chats.find((c) => c.chat_id === selected)?.last) {
      setFilter("");
      setUnread(false);
    }
  }, [selected]);
  const term = filter.trim().toLowerCase();
  const username = searchUsername(filter);
  const normalized = username.toLowerCase();
  const results = chats.filter(
    (c) =>
      (!unread || c.unread) &&
      ([c.peer.display_name, c.last?.body].some((v) =>
        v?.toLowerCase().includes(term),
      ) ||
        (normalized && c.peer.snapgram_id?.toLowerCase().includes(normalized))),
  );
  const lookup =
    db &&
    validUsername(username) &&
    !results.some((c) => c.peer.snapgram_id?.toLowerCase() === normalized);
  return (
    <>
      <div className="rail-head">
        <Brand />
        <IconButton
          label={t("Calls", "कॉल")}
          icon={Phone}
          aria-pressed={showCalls}
          onClick={() => setShowCalls(!showCalls)}
        />
        <IconButton
          label={t("Settings", "सेटिंग्स")}
          icon={Settings}
          onClick={() => open("settings")}
        />
        {profile && (
          <button
            className="me"
            title={t("Profile", "प्रोफ़ाइल")}
            aria-label={t("Profile", "प्रोफ़ाइल")}
            onClick={() => open("profile")}
          >
            <Avatar name={profile.display_name} />
          </button>
        )}
      </div>
      <div className="conversation-pane">
        {showCalls ? (
          <CallsPane
            calls={calls}
            chats={chats}
            back={() => setShowCalls(false)}
            more={more}
            paging={paging}
            loadMore={loadMore}
          />
        ) : (
          <>
            <div className="tools">
              <div className="title">
                <h1>{t("Chats", "चैट")}</h1>
                <MoreActions
                  label={t("Chats menu", "चैट मेन्यू")}
                  items={[
                    [Phone, t("Calls", "कॉल"), () => setShowCalls(true)],
                    [
                      SunMoon,
                      t("Appearance", "दिखावट"),
                      () => open("appearance"),
                    ],
                    [Settings, t("Settings", "सेटिंग्स"), () => open("settings")],
                    [
                      Headphones,
                      t("Contact support", "सपोर्ट से संपर्क करें"),
                      () => open("support"),
                    ],
                  ]}
                />
              </div>
              <label className="search">
                <Search size={18} />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={t("Search chats or username", "चैट या यूज़रनेम खोजें")}
                  aria-label={t("Search chats", "चैट खोजें")}
                />
              </label>
              <div className="filters">
                {[false, true].map((v) => (
                  <button
                    key={String(v)}
                    aria-pressed={v === unread}
                    onClick={() => setUnread(v)}
                  >
                    {v ? t("Unread", "बिना पढ़े") : t("All", "सभी")}
                  </button>
                ))}
              </div>
            </div>
            <nav className="chat-list" aria-label={t("Conversations", "चैट")}>
              {lookup && (
                <IdSearch
                  key={normalized}
                  value={username}
                  ownId={profile.snapgram_id}
                  create={async (id) => {
                    await create(id);
                    setFilter("");
                    setUnread(false);
                  }}
                />
              )}
              {results.map((c) => {
                const date = c.last && new Date(c.last.created_at);
                return (
                  <button
                    className="entry"
                    key={c.chat_id}
                    aria-current={c.chat_id === selected}
                    onClick={() => select(c.chat_id)}
                  >
                    <Avatar name={c.peer.icon || c.peer.display_name} />
                    <span className="cell">
                      <strong>{c.peer.display_name}</strong>
                      <span>
                        {c.last?.body ||
                          t("No messages yet", "अभी कोई मैसेज नहीं")}
                      </span>
                    </span>
                    <span className="meta">
                      {date &&
                        (date.toDateString() === new Date().toDateString()
                          ? date.toLocaleTimeString(settings.lang, {
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : date.toLocaleDateString(settings.lang, {
                              day: "numeric",
                              month: "short",
                            }))}
                      {c.unread && (
                        <span
                          className="unread"
                          role="img"
                          aria-label={t("Unread", "बिना पढ़े")}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
              {!lookup && !results.length && (
                <p className="empty">
                  {!loaded
                    ? t("Loading chats…", "चैट लोड हो रही हैं…")
                    : term
                      ? t(
                          "No matches in loaded chats",
                          "लोड की गई चैट में कुछ नहीं मिला",
                        )
                      : unread
                        ? t("All caught up", "सभी पढ़े गए")
                        : t(
                            "No chats yet. Start a new chat.",
                            "अभी कोई चैट नहीं। नई चैट शुरू करें।",
                          )}
                </p>
              )}
              {more && (
                <button
                  className="secondary"
                  disabled={paging}
                  onClick={loadMore}
                >
                  {t("Load more chats", "और चैट लोड करें")}
                </button>
              )}
            </nav>
          </>
        )}
        <div className="list-bottom">
          {!db && (
            <div className="demo">
              <Monitor size={17} />
              {t("Only on this device", "सिर्फ़ इस डिवाइस पर")}
            </div>
          )}
          <IconButton
            className="icon new-chat"
            label={t("New chat", "नई चैट")}
            icon={SquarePen}
            onClick={() => open("create")}
          />
        </div>
      </div>
    </>
  );
}
