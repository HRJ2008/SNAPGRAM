import { useState, useEffect, useRef } from "react";
import { db, query } from "../../lib/supabase";

export async function availability(active, share = null) {
  if (!db) return;
  return query(db.rpc("set_availability", { active, share }));
}
export function useAvailability(user) {
  useEffect(() => {
    if (!db) return;
    let last = 0,
      hidden = false;
    function touch() {
      if (!document.hidden && (hidden || Date.now() - last > 60000)) {
        last = Date.now();
        hidden = false;
        availability(true).catch(() => {});
      }
    }
    function away() {
      hidden = true;
      availability(false).catch(() => {});
    }
    function visibility() {
      if (document.hidden) away();
      else touch();
    }
    touch();
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    window.addEventListener("online", touch);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("online", touch);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [user]);
}
export function useDelivered(chats, user) {
  const confirmed = useRef(new Map());
  useEffect(() => {
    if (!db) return;
    const send = () => {
      const items = chats
        .filter(
          (c) =>
            c.last &&
            c.last.sender_id !== user &&
            confirmed.current.get(c.chat_id) !== c.last.id,
        )
        .map((c) => ({ chat: c.chat_id, mid: c.last.id }));
      for (let i = 0; i < items.length; i += 100) {
        const batch = items.slice(i, i + 100);
        for (const item of batch) confirmed.current.set(item.chat, item.mid);
        Promise.resolve()
          .then(() => query(db.rpc("confirm_delivery", { items: batch })))
          .catch(() => {
            for (const item of batch)
              if (confirmed.current.get(item.chat) === item.mid)
                confirmed.current.delete(item.chat);
          });
      }
    };
    const timer = setTimeout(send, 150);
    window.addEventListener("online", send);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", send);
    };
  }, [chats, user]);
}

export function useSignals(chat, user, t, lang, members) {
  const [typing, setTyping] = useState(null);
  const [peer, setPeer] = useState(null);
  const [receipts, setReceipts] = useState({});
  const last = useRef(0),
    stop = useRef(null);
  const id = chat.chat_id;
  function signal(active) {
    if (!db || !navigator.onLine || chat.blocked || (!active && !last.current))
      return;
    clearTimeout(stop.current);
    if (active) stop.current = setTimeout(() => signal(false), 1800);
    if (active && Date.now() - last.current < 2500) return;
    last.current = active ? Date.now() : 0;
    Promise.resolve()
      .then(() => query(db.rpc("typing_signal", { target: id, active })))
      .catch(() => {});
  }
  useEffect(() => {
    if (!db || chat.blocked) return;
    let alive = true,
      timer;
    const peerId = chat.group_name ? null : chat.peer_id;
    function update(row) {
      if (alive && row?.user_id && row.user_id !== user)
        setReceipts((old) => ({
          ...old,
          [row.user_id]: {
            delivered: Math.max(
              row.delivered,
              old[row.user_id]?.delivered ?? 0,
            ),
            seen: Math.max(row.seen, old[row.user_id]?.seen ?? 0),
          },
        }));
    }
    const channel = db
      .channel("typing:" + id, { config: { private: true } })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_receipts",
          filter: "chat_id=eq." + id,
        },
        (e) => update(e.new),
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (
          !alive ||
          payload?.sender === user ||
          typeof payload?.active !== "boolean"
        )
          return;
        clearTimeout(timer);
        setTyping(payload.active ? payload.sender : null);
        timer = setTimeout(() => setTyping(null), 4500);
      });
    if (peerId)
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "availability",
          filter: "user_id=eq." + peerId,
        },
        (e) => {
          if (alive) setPeer(e.new);
        },
      );
    function refresh() {
      query(db.from("chat_receipts").select("*").eq("chat_id", id))
        .then((rows) => rows.forEach(update))
        .catch(() => {});
      if (peerId)
        query(
          db
            .from("availability")
            .select("*")
            .eq("user_id", peerId)
            .maybeSingle(),
        )
          .then((row) => {
            if (alive) setPeer(row);
          })
          .catch(() => {});
    }
    channel.subscribe((state) => {
      if (state === "SUBSCRIBED") refresh();
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(stop.current);
      signal(false);
      db.removeChannel(channel);
    };
  }, [id, chat.blocked, user]);
  useEffect(() => {
    if (!peer?.online) return;
    const timeout = setTimeout(
      () =>
        setPeer((prev) => (prev === peer ? { ...prev, online: false } : prev)),
      Math.max(0, Date.parse(peer.last_seen) + 125000 - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [peer]);
  let label = "";
  if (typing)
    label =
      (members?.[typing] ? members[typing] + " " : "") +
      t("typing…", "लिख रहे हैं…");
  else if (peer?.visible && peer.last_seen)
    label = peer.online
      ? t("Online", "ऑनलाइन")
      : t("Last seen ", "पिछली बार ") +
        new Date(peer.last_seen).toLocaleString(lang, {
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        });
  const others = members
    ? Object.keys(members).filter((k) => k !== user)
    : Object.keys(receipts);
  const minimum = (field) =>
    others.length
      ? Math.min(...others.map((k) => receipts[k]?.[field] || 0))
      : 0;
  return {
    signal,
    receipts,
    label: chat.blocked ? "" : label,
    typing,
    seen: minimum("seen"),
    delivered: minimum("delivered"),
  };
}
