import { useState, useEffect, useRef } from "react";
import { db } from "./lib/supabase";
import {
  updateProfile,
  startChat,
  validUsername,
} from "./features/contacts/contacts";
import ProfileSetup from "./features/contacts/ProfileSetup";
import { useApp, read, save, Avatar } from "./ui";
import {
  samples,
  inbox,
  mergeChats,
  pageSize,
  localSend,
} from "./features/chats/chats";
import { Profile, NewChat } from "./features/contacts/ContactList";
import ChatList from "./features/chats/ChatList";
import ChatView from "./features/chats/ChatView";
import { useCalls } from "./features/calls/useCalls";
import CallDialog from "./features/calls/CallDialog";
import Panels from "./Panels";

export default function Messenger({ stack }) {
  if (!db) return <Inbox stack={stack} />;
  return (
    <ProfileSetup>
      {(profile) => <Inbox stack={stack} initialProfile={profile} />}
    </ProfileSetup>
  );
}

function Inbox({ stack, initialProfile }) {
  const { user, t, close, open, settings } = useApp();
  const calls = useCalls(user.id);
  const [data, setData] = useState(() =>
    db ? { profile: initialProfile, chats: [] } : read("demo", samples(t)),
  );
  const { profile, chats } = data;
  const [selected, select] = useState(() =>
    !db && matchMedia("(min-width: 761px)").matches ? chats[0]?.chat_id : null,
  );
  const [error, setError] = useState(false);
  const [revision, retry] = useState(0);
  const [more, setMore] = useState(false);
  const [loaded, setLoaded] = useState(!db);
  const [paging, setPaging] = useState(false);
  const [storageWarning, setWarning] = useState(false);
  const chat = chats.find((c) => c.chat_id === selected);
  const drafts = useRef(new Map());
  const page = stack.at(-1);
  function local(next) {
    if (!save("demo", next)) {
      setWarning(true);
      throw new Error("Storage unavailable");
    }
    setData(next);
  }
  function merge(rows) {
    setData((d) => ({ ...d, chats: mergeChats(d.chats, rows) }));
  }
  useEffect(() => {
    if (!db) {
      if (!save("demo", data)) setWarning(true);
      function syncDemo(e) {
        if (e.key === "snapgram:demo" && e.newValue)
          setData(read("demo", data));
      }
      window.addEventListener("storage", syncDemo);
      return () => window.removeEventListener("storage", syncDemo);
    }
    let active = true;
    let ready = false;
    // Coalesce bursts into a single targeted lookup per changed conversation.
    const pending = new Map();
    async function load() {
      try {
        const rows = await inbox();
        if (!active) return;
        merge(rows);
        setLoaded(true);
        setMore(rows.length === pageSize);
        if (ready) setError(false);
      } catch {
        if (active) setError(true);
      }
    }
    load();
    const channel = db
      .channel("inbox:" + user.id)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_members",
          filter: "user_id=eq." + user.id,
        },
        async ({ new: row }) => {
          if (!active || !row.chat_id) return;
          if (pending.has(row.chat_id)) return;
          const timer = setTimeout(async () => {
            pending.delete(row.chat_id);
            try {
              const rows = await inbox(null, row.chat_id);
              if (active) merge(rows);
            } catch {
              if (active) setError(true);
            }
          }, 100);
          pending.set(row.chat_id, timer);
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          ready = true;
          load();
        } else {
          ready = false;
          setError(true);
        }
      });
    return () => {
      active = false;
      pending.forEach(clearTimeout);
      db.removeChannel(channel);
    };
  }, [user.id, revision]);
  useEffect(() => {
    if (!chat?.unread || db) return;
    const next = {
      ...data,
      chats: chats.map((c) => (c === chat ? { ...c, unread: false } : c)),
    };
    if (!save("demo", next)) setWarning(true);
    setData(next);
  }, [selected, chat?.unread, chat?.last?.id]);
  async function loadMore() {
    setPaging(true);
    try {
      const rows = await inbox(chats.at(-1).activity);
      merge(rows);
      setMore(rows.length === pageSize);
    } catch {
      setError(true);
    } finally {
      setPaging(false);
    }
  }
  async function create(value) {
    let id;
    if (db) {
      id = await startChat(value);
      const rows = await inbox(null, id);
      if (!rows.length) throw new Error();
      merge(rows);
    } else {
      id = crypto.randomUUID();
      local({
        profile,
        chats: [
          { chat_id: id, peer: { display_name: value }, messages: [] },
          ...chats,
        ],
      });
    }
    select(id);
    close();
  }
  async function update(changes) {
    if (db) {
      const saved = await updateProfile(user.id, changes);
      setData((d) => ({ ...d, profile: saved }));
    } else local({ profile: changes, chats });
    close();
  }
  function reset() {
    const fresh = samples(t);
    if (!save("demo", fresh)) {
      setWarning(true);
      close();
      return;
    }
    drafts.current.clear();
    select(null);
    setData(fresh);
    close();
  }
  return (
    <main
      className={"messenger" + (chat ? " viewing" : "")}
      data-theme={settings.theme}
    >
      <aside>
        <ChatList
          {...{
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
          }}
        />
        {error && (
          <button
            role="alert"
            className="alert"
            onClick={() => retry((n) => n + 1)}
          >
            {t("Sync issue · Retry", "सिंक में समस्या · फिर कोशिश करें")}
          </button>
        )}
      </aside>
      {storageWarning && (
        <button
          className="toast"
          role="alert"
          onClick={() => setWarning(false)}
        >
          {t(
            "Storage unavailable or full. Changes may not be saved.",
            "स्टोरेज उपलब्ध नहीं है या भर गया है। बदलाव सेव नहीं हो सकते।",
          )}{" "}
          ×
        </button>
      )}
      {chat ? (
        <ChatView
          key={chat.chat_id}
          chat={chat}
          calls={calls}
          drafts={drafts.current}
          localSend={(text) =>
            local({ profile, chats: localSend(chats, selected, text) })
          }
          exit={() => select(null)}
        />
      ) : (
        <section className="empty welcome-chat">
          <img alt="" src="/globe.png" />
          <h2>{t("Your conversations", "आपकी चैट")}</h2>
          <p>
            {t(
              "Select a conversation or start a new one.",
              "चैट चुनें या नई चैट शुरू करें।",
            )}
          </p>
          <button className="primary" onClick={() => open("create")}>
            {t("New chat", "नई चैट")}
          </button>
        </section>
      )}
      <Panels stack={stack} reset={reset}>
        {page === "profile" &&
          (profile ? (
            <Profile profile={profile} update={update} />
          ) : (
            <p>
              {error
                ? t("Profile unavailable", "प्रोफ़ाइल उपलब्ध नहीं है")
                : t("Loading…", "लोड हो रहा है…")}
            </p>
          ))}
        {page === "create" && (
          <NewChat create={create} ownId={profile.snapgram_id} />
        )}
        {page === "info" && chat && (
          <div className="stack">
            <Avatar name={chat.peer.icon || chat.peer.display_name} />
            <h3>{chat.peer.display_name}</h3>
            {db ? (
              <>
                <p>{chat.peer.about}</p>
                {validUsername(chat.peer.snapgram_id) && (
                  <code>@{chat.peer.snapgram_id}</code>
                )}
              </>
            ) : (
              <p>
                {t("Messages stay in this browser.", "मैसेज इस ब्राउज़र में रहते हैं।")}
              </p>
            )}
          </div>
        )}
      </Panels>
      {calls.state && <CallDialog calls={calls} />}
    </main>
  );
}
