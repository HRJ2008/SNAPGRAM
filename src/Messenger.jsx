import { useState, useEffect, useRef } from "react";
import { db, query } from "./lib/supabase";
import {
  updateProfile,
  startChat,
  validUsername,
} from "./features/contacts/contacts";

import { useApp, read, save, Avatar } from "./ui";
import {
  samples,
  inbox,
  inboxCursor,
  mergeChats,
  pageSize,
  localSend,
} from "./features/chats/chats";
import { Profile, NewChat } from "./features/contacts/ContactList";
import ChatList from "./features/chats/ChatList";
import ChatView from "./features/chats/ChatView";
import { useCalls } from "./features/calls/useCalls";
import CallDialog from "./features/calls/CallDialog";
import { recentPages } from "./features/messages/recent";
import ConversationPanels from "./features/chats/ConversationPanels";
import { manage } from "./features/chats/actions";
import { useOutbox } from "./features/messages/useOutbox";
import { useAvailability, useDelivered } from "./features/messages/useSignals";
import Panels from "./Panels";
import "./settings.css";
import "./mobile.css";
import { useInboxMarks } from "./features/android/inboxMarks";

export default function Messenger({ stack, initialProfile, initial }) {
  const { user, t, close, open, settings } = useApp();
  const calls = useCalls(user.id);
  const [cache] = useState(() => recentPages());
  useEffect(() => {
    if (!db) return;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 250));
    const token = idle(() => cache.warm(initial?.find((c) => c.last)));
    return () => {
      (window.cancelIdleCallback || clearTimeout)(token);
      cache.clear();
    };
  }, [cache]);
  const [data, setData] = useState(() =>
    db
      ? { profile: initialProfile, chats: initial ?? [] }
      : read("demo", samples(t)),
  );
  const { profile, chats } = data;
  useAvailability(user.id);
  useDelivered(chats, user.id);
  const [latestSent, setLatestSent] = useState(null);
  function onShared(m) {
    setLatestSent(m);
    cache.remove(m.chat_id);
    setData((old) => ({
      ...old,
      chats: old.chats.map((c) =>
        c.chat_id === m.chat_id && (!c.last || c.last.id < m.id)
          ? { ...c, last: m }
          : c,
      ),
    }));
  }
  const outbox = useOutbox(user.id, onShared);
  const byId = useRef(new Map());
  useEffect(() => {
    byId.current = new Map(chats.map((c) => [c.chat_id, c]));
  }, [chats]);
  const [selected, select] = useState(() =>
    !db && matchMedia("(min-width: 761px)").matches ? chats[0]?.chat_id : null,
  );
  const [feedback, notify] = useState("");
  const marks = useInboxMarks(notify);
  const savedIds = useRef([]);
  savedIds.current = [...new Set([...marks.pins, ...marks.favorites])];
  const [error, setError] = useState(false);
  const [revision, retry] = useState(0);
  const [more, setMore] = useState(initial?.length === pageSize);
  const [loaded, setLoaded] = useState(!db || !!initial);
  const [paging, setPaging] = useState(false);
  const [storageWarning, setWarning] = useState(false);
  const chat = chats.find((c) => c.chat_id === selected);
  const drafts = useRef(new Map());
  const activeChat = useRef(selected);
  useEffect(() => {
    activeChat.current = selected;
  }, [selected]);
  const page = stack.at(-1);
  const inSettings = stack[0] === "settings";
  const detail = inSettings && stack.length > 1;
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 760px)").matches,
  );
  useEffect(() => {
    const screen = matchMedia("(max-width: 760px)");
    const resize = () => setCompact(screen.matches);
    resize();
    screen.addEventListener("change", resize);
    return () => screen.removeEventListener("change", resize);
  }, []);
  const covered = detail || (inSettings && compact);
  function local(next) {
    if (!save("demo", next)) {
      setWarning(true);
      throw new Error("Storage unavailable");
    }
    setData(next);
  }
  function merge(rows) {
    for (const row of rows)
      if (row.hidden) {
        cache.remove(row.chat_id);
        drafts.current.delete(row.chat_id);
      }
    setData((d) => ({
      ...d,
      chats: mergeChats(d.chats, rows).filter((c) => !c.hidden),
    }));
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
    async function load(after) {
      try {
        const snapshot = new Map(byId.current);
        let rows = await inbox(null, null, after);
        if (!active) return;
        const boundary = after ?? inboxCursor(Array.from(snapshot.values()));
        const pages = [...rows];
        while (
          boundary > 0 &&
          rows.length === pageSize &&
          rows.at(-1).activity > boundary
        ) {
          rows = await inbox(rows.at(-1).activity, null, boundary);
          if (!active) return;
          pages.push(...rows);
        }
        const pageCount = pages.length;
        const known = new Set(pages.map((row) => row.chat_id));
        const missing = savedIds.current.filter((id) => !known.has(id));
        if (missing.length) {
          const extra = await inbox(null, missing);
          if (!active) return;
          for (const row of extra) {
            if (!known.has(row.chat_id))
              pages.push({ ...row, supplemental: true });
          }
        }
        for (const row of pages)
          if (
            byId.current.get(row.chat_id)?.content_version !==
            row.content_version
          )
            cache.remove(row.chat_id);
        if (after == null && boundary > 0) {
          // Reconcile deleted, hidden and left chats even when the corresponding event was missed.
          const present = new Set(pages.map((c) => c.chat_id));
          for (const row of snapshot.values()) {
            if (
              (row.activity >= boundary ||
                (row.supplemental && missing.includes(row.chat_id))) &&
              !present.has(row.chat_id) &&
              row === byId.current.get(row.chat_id)
            )
              pages.push({ ...row, hidden: true });
          }
        }
        merge(pages);
        setLoaded(true);
        if (!byId.current.size) setMore(pageCount >= pageSize);
        if (ready) setError(false);
      } catch {
        if (active) setError(true);
      }
    }
    const reconnect = () => {
      cache.invalidate();
      load();
    };
    window.addEventListener("online", reconnect);
    let first = true;
    if (!initial || revision) load();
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
          if (row.hidden) {
            merge([row]);
            return;
          }
          // Read receipts, mute and block events already contain all modified fields.
          const known = byId.current.get(row.chat_id);
          if (known && known.content_version !== row.content_version)
            cache.remove(row.chat_id);
          if (
            known &&
            known.content_version === row.content_version &&
            row.activity === known.activity &&
            (known.last?.id ?? null) === row.last_message_id
          ) {
            if (
              known.archived !== row.archived ||
              known.wallpaper !== row.wallpaper ||
              known.pinned_id !== row.pinned_id ||
              known.unread !== row.unread ||
              known.muted !== row.muted ||
              known.blocked !== row.blocked
            )
              merge([
                {
                  ...known,
                  archived: row.archived,
                  wallpaper: row.wallpaper,
                  pinned_id: row.pinned_id,
                  unread: row.unread,
                  muted: row.muted,
                  blocked: row.blocked,
                },
              ]);
            return;
          }
          if (pending.has(row.chat_id)) return;
          const timer = setTimeout(async () => {
            pending.delete(row.chat_id);
            try {
              const rows = await inbox(null, row.chat_id);
              if (active) {
                if (known?.supplemental && rows[0]?.activity === known.activity)
                  rows[0].supplemental = true;
                merge(rows);
                if (
                  rows[0] &&
                  !rows[0].hidden &&
                  row.chat_id !== activeChat.current &&
                  cache.frequent(row.chat_id)
                )
                  cache.warm(rows[0]);
              }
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
          if (!first) reconnect();
          else if (initial && !revision) load();
          first = false;
        } else {
          ready = false;
          setError(true);
        }
      });
    return () => {
      active = false;
      window.removeEventListener("online", reconnect);
      pending.forEach(clearTimeout);
      db.removeChannel(channel);
    };
  }, [user.id, revision]);
  useEffect(() => {
    if (covered || !chat?.unread || db) return;
    const next = {
      ...data,
      chats: chats.map((c) => (c === chat ? { ...c, unread: false } : c)),
    };
    if (!save("demo", next)) setWarning(true);
    setData(next);
  }, [selected, chat?.unread, chat?.last?.id, covered]);
  async function loadMore() {
    setPaging(true);
    try {
      const rows = await inbox(inboxCursor(chats));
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
      let rows = await inbox(null, id);
      if (rows[0]?.hidden) {
        await manage([id], "reopen");
        rows = await inbox(null, id);
      }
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
  async function preference(setting, choice) {
    const id = chat.chat_id;
    await query(
      db.rpc("chat_preference", {
        target: id,
        setting,
        choice: choice == null ? null : String(choice),
      }),
    );
    const patch =
      setting === "archive"
        ? { archived: choice }
        : setting === "pin"
          ? { pinned_id: choice }
          : { wallpaper: choice };
    setData((old) => ({
      ...old,
      chats: old.chats.map((row) =>
        row.chat_id === id ? { ...row, ...patch } : row,
      ),
    }));
    if (setting === "archive") select(null);
  }
  async function applyAction(action, ids = []) {
    const targets = new Set(ids);
    const remove = action === "delete" || action === "leave";
    const updateRows = (rows) =>
      rows
        .filter((row) => !(remove && targets.has(row.chat_id)))
        .map((row) => {
          if (action !== "read_all" && !targets.has(row.chat_id)) return row;
          if (action === "read_all" || action === "read")
            return { ...row, unread: false };
          if (action === "mute" || action === "unmute")
            return { ...row, muted: action === "mute" };
          if (action === "block" || action === "unblock")
            return { ...row, blocked: action === "block" };
          return row;
        });
    try {
      if (db) {
        await manage(ids, action);
        setData((old) => ({ ...old, chats: updateRows(old.chats) }));
      } else local({ ...data, chats: updateRows(chats) });
      if (remove) {
        marks.forget(targets);
        await outbox.forget(targets);
        for (const id of ids) {
          cache.remove(id);
          drafts.current.delete(id);
        }
        if (targets.has(selected)) select(null);
      }
      if (action === "read_all")
        notify(t("All chats marked as read", "सभी चैट पढ़ी गईं"));
      return true;
    } catch {
      notify(
        t(
          "Could not update chats. Try again.",
          "चैट अपडेट नहीं हुई। फिर कोशिश करें।",
        ),
      );
      return false;
    }
  }
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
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
      className={"messenger" + (chat && !inSettings ? " viewing" : "")}
      data-settings={inSettings ? (detail ? "detail" : "menu") : undefined}
      data-theme={settings.theme}
    >
      <aside>
        <ChatList
          marks={marks}
          drafts={drafts.current}
          compact={compact}
          settingsPage={inSettings ? stack[1] || "settings" : null}
          {...{
            profile,
            cache,
            calls,
            onChange: applyAction,
            pending: outbox.items,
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
      {feedback && (
        <button className="toast" onClick={() => notify("")}>
          {feedback}
        </button>
      )}
      {(storageWarning || outbox.unavailable) && (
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
          covered={covered}
          key={chat.chat_id + ":" + (chat.cleared_through ?? 0)}
          marks={marks}
          cache={cache}
          preference={preference}
          onShared={onShared}
          contacts={chats}
          outbox={outbox}
          latestSent={latestSent}
          more={more}
          paging={paging}
          loadMore={loadMore}
          onChange={applyAction}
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
          <img alt="" src="/globe.png" loading="lazy" decoding="async" />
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
        <ConversationPanels
          cache={cache}
          page={page}
          chats={chats}
          chat={chat}
          more={more}
          paging={paging}
          loadMore={loadMore}
          onGroup={async (id) => {
            merge(await inbox(null, id));
            select(id);
            close();
          }}
          onChange={applyAction}
        />
        {page === "info" && chat && !chat.group_name && (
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
