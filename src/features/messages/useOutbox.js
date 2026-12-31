import { useEffect, useState, useRef } from "react";
import { db, query } from "../../lib/supabase";
import { read, save } from "../../ui";

export function clearOutbox(user) {
  try {
    localStorage.removeItem("snapgram:outbox:" + user);
  } catch {}
}

// A unique key on the server makes retries safe even when two tabs reconnect.
export function useOutbox(user, onSent) {
  const key = "outbox:" + user;
  const [items, setItems] = useState(() => (db ? read(key, []) : []));
  const active = useRef(true);
  const sending = useRef(false);
  const sent = useRef(onSent);
  sent.current = onSent;
  function change(update) {
    const rows = update(read(key, []));
    if (!save(key, rows)) throw Error("Storage unavailable");
    setItems(rows);
  }
  const retryTimer = useRef();
  const retries = useRef(0);
  async function flush() {
    if (!active.current || !db || sending.current || !navigator.onLine) return;
    sending.current = true;
    try {
      while (active.current && navigator.onLine) {
        const item = read(key, []).find((row) => !row.failed);
        if (!item) break;
        try {
          const { data } = await db.auth.getSession();
          if (!active.current || data.session?.user?.id !== user) break;
          const message = await query(
            db.rpc("send_message", {
              target: item.chat_id,
              content: item.body,
              nonce: item.client_id,
              parent: item.reply_to,
              forwarded: item.forwarded,
            }),
          );
          if (!active.current) return;
          if (!message?.id) throw Error("Missing confirmation");
          retries.current = 0;
          sent.current(message);
          change((rows) =>
            rows.filter((row) => row.client_id !== item.client_id),
          );
        } catch (error) {
          if (!active.current) return;
          if (!navigator.onLine) break;
          if (!error.code && retries.current < 3) {
            clearTimeout(retryTimer.current);
            retryTimer.current = setTimeout(
              flush,
              1500 * 2 ** retries.current++,
            );
            break;
          }
          change((rows) =>
            rows.map((row) =>
              row.client_id === item.client_id ? { ...row, failed: true } : row,
            ),
          );
        }
      }
    } finally {
      sending.current = false;
    }
  }
  useEffect(() => {
    if (!db) return;
    active.current = true;
    const sync = (e) => {
      if (e.key === "snapgram:" + key) setItems(read(key, []));
    };
    window.addEventListener("storage", sync);
    window.addEventListener("online", flush);
    flush();
    return () => {
      active.current = false;
      clearTimeout(retryTimer.current);
      window.removeEventListener("storage", sync);
      window.removeEventListener("online", flush);
    };
  }, [key]);
  return {
    items,
    send(chat_id, body, reply_to = null, forwarded = false) {
      const client_id = crypto.randomUUID();
      change((rows) => [
        ...rows,
        {
          client_id,
          id: client_id,
          chat_id,
          body,
          reply_to,
          forwarded,
          created_at: new Date().toISOString(),
          sender_id: user,
          pending: true,
        },
      ]);
      flush();
    },
    retry(id) {
      retries.current = 0;
      change((rows) =>
        rows.map((row) =>
          row.client_id === id ? { ...row, failed: false } : row,
        ),
      );
      flush();
    },
    discard(id) {
      change((rows) => rows.filter((row) => row.client_id !== id));
    },
    forget(ids) {
      if (db) change((rows) => rows.filter((row) => !ids.has(row.chat_id)));
    },
  };
}
