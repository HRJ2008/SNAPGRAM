import { useEffect, useState, useRef } from "react";
import { db } from "../../lib/supabase";
import { read } from "../../ui";
import { deviceDB, records, migrateQueue, updateQueue } from "./deviceStore";

export async function clearOutbox(user) {
  try {
    localStorage.removeItem("snapgram:outbox:" + user);
  } catch {}
  if (user) await updateQueue(user, () => null).catch(() => {});
}
export function useOutbox(user, onSent) {
  const [items, setItems] = useState([]);
  const [unavailable, setUnavailable] = useState(false);
  const active = useRef(false),
    running = useRef(false),
    changed = useRef(false),
    timer = useRef(),
    channel = useRef(),
    sent = useRef(onSent);
  sent.current = onSent;
  async function refresh(broadcast = true) {
    const rows = await records(user);
    if (active.current) {
      setItems(rows);
      setUnavailable(false);
    }
    if (broadcast) channel.current?.postMessage("sync");
    return rows;
  }
  async function deliver() {
    let queue = await records(user);
    const waiting = new Set();
    let wake = Infinity;
    for (const m of queue) {
      if (!active.current || !navigator.onLine) return;
      if (m.failed || waiting.has(m.chat_id)) continue;
      if (m.next > Date.now()) {
        wake = Math.min(wake, m.next);
        waiting.add(m.chat_id);
        continue;
      }
      const store = await deviceDB();
      if (!(await store.get("outbox", [user, m.client_id]))) continue;
      let permanent = false,
        message;
      try {
        const { data } = await db.auth.getSession();
        if (!active.current || data.session?.user?.id !== user) return;
        const request = m.envelope
          ? db.rpc("send_sealed", {
              target: m.chat_id,
              nonce: m.client_id,
              packet: m.envelope,
            })
          : db.rpc("send_message", {
              target: m.chat_id,
              content: m.body,
              nonce: m.client_id,
              parent: m.reply_to,
              forwarded: m.forwarded,
            });
        const response = await request.abortSignal(AbortSignal.timeout(20000));
        if (response.error) {
          permanent =
            response.status >= 400 &&
            response.status < 500 &&
            ![401, 408, 409, 425, 429].includes(response.status) &&
            response.error.code !== "PT429";
          throw response.error;
        }
        if (!response.data?.id) throw Error("Missing confirmation");
        message = response.data;
      } catch {
        if (!active.current) return;
        const attempts = (m.attempts || 0) + 1;
        const next =
          Date.now() +
          Math.min(60000, 1000 * 2 ** Math.min(6, attempts)) +
          Math.random() * 700;
        await updateQueue(user, (row) =>
          row.client_id === m.client_id
            ? { ...row, failed: permanent, attempts, next }
            : row,
        );
        if (!permanent) {
          waiting.add(m.chat_id);
          wake = Math.min(wake, next);
        }
        await refresh();
        continue;
      }
      await store.delete("outbox", [user, m.client_id]);
      if (active.current) sent.current(message);
      await refresh();
    }
    if (active.current && isFinite(wake))
      timer.current = setTimeout(flush, Math.max(1, wake - Date.now()));
  }
  async function flush() {
    if (!active.current || !db || !navigator.onLine) return;
    if (running.current) {
      changed.current = true;
      return;
    }
    running.current = true;
    clearTimeout(timer.current);
    try {
      if (navigator.locks)
        await navigator.locks.request("snapgram-outbox:" + user, deliver);
      else await deliver();
    } catch {
      setUnavailable(true);
      timer.current = setTimeout(flush, 5000);
    } finally {
      running.current = false;
      if (changed.current) {
        changed.current = false;
        flush();
      }
    }
  }
  useEffect(() => {
    if (!db) return;
    active.current = true;
    if (window.BroadcastChannel) {
      channel.current = new BroadcastChannel("snapgram-queue:" + user);
      channel.current.onmessage = () =>
        refresh(false).catch(() => setUnavailable(true));
    }
    (async () => {
      const key = "outbox:" + user;
      const old = read(key, []);
      if (old.length) {
        await migrateQueue(user, old);
        localStorage.removeItem("snapgram:" + key);
      }
      await refresh(false);
      flush();
    })().catch(() => setUnavailable(true));
    const resume = () => {
      if (!document.hidden) flush();
    };
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active.current = false;
      clearTimeout(timer.current);
      channel.current?.close();
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [user]);
  async function change(fn) {
    if (!db) return;
    try {
      await updateQueue(user, fn);
      await refresh();
      flush();
    } catch {
      setUnavailable(true);
    }
  }
  return {
    items,
    unavailable,
    async send(
      chat_id,
      body,
      reply_to = null,
      forwarded = false,
      sealed = null,
    ) {
      const client_id = sealed?.nonce ?? crypto.randomUUID();
      const store = await deviceDB();
      await store.add("outbox", {
        client_id,
        id: client_id,
        chat_id,
        body,
        reply_to,
        forwarded,
        envelope: sealed?.packet,
        created_at: new Date().toISOString(),
        sender_id: user,
        pending: true,
      });
      await refresh();
      flush();
    },
    retry: (id) =>
      change((m) =>
        m.client_id === id ? { ...m, attempts: 0, failed: false, next: 0 } : m,
      ),
    discard: (id) => change((m) => (m.client_id === id ? null : m)),
    forget: (ids) => change((m) => (ids.has(m.chat_id) ? null : m)),
  };
}
