import { useEffect, useState, useCallback } from "react";
import { db, query } from "../../lib/supabase";
import { history, historySize, mergeMessages } from "./messages";

export function useRealtimeMessages(chat, cache) {
  const [list, setList] = useState(() => cache.peek(chat.chat_id) ?? []);
  useEffect(() => {
    if (db && list.length) cache.put(chat.chat_id, list);
  }, [list]);
  const [status, setStatus] = useState(list.length ? "ready" : "loading");
  const [more, setMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const id = chat.chat_id;
  const append = useCallback(
    (m) =>
      setList((old) =>
        old.length && m.id < old[0].id && m.revision > 0
          ? old
          : mergeMessages(old, [m]),
      ),
    [],
  );
  // Mark only the message actually loaded. A newer arrival cannot be cleared by a stale request.
  const latest = list.at(-1)?.id;
  useEffect(() => {
    if (!db || !chat.unread || latest !== chat.last?.id || !latest) return;
    function seen() {
      if (!document.hidden)
        query(db.rpc("mark_read", { target: id, seen: latest })).catch(() =>
          setStatus("error"),
        );
    }
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [latest, chat.unread, chat.last?.id, id, revision]);
  useEffect(() => {
    if (!db) return;
    let active = true;
    let failed = false;
    let generation = 0;
    async function reload(force = false) {
      const current = ++generation;
      try {
        const page = await cache.load(chat, force);
        if (!active || current !== generation) return;
        // After a long disconnect, discard disjoint history so paging can fill the gap.
        setList((old) => {
          const gap =
            page.length === historySize &&
            old.length &&
            !old.some((m) => m.id === page[0].id);
          return mergeMessages(
            gap ? old.filter((m) => m.id > page.at(-1).id) : old,
            page,
          );
        });
        setMore(page.length === historySize);
        setStatus(failed ? "error" : "ready");
      } catch {
        if (active) setStatus("error");
      }
    }
    let subscribed = false;
    cache.visit(id);
    cache.cancel();
    const channel = db
      .channel("history:" + id)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: "chat_id=eq." + id,
        },
        ({ new: m }) => {
          if (active && m?.id && m.id > (chat.cleared_through ?? 0)) append(m);
        },
      )
      .subscribe((state) => {
        if (!active) return;
        if (state === "SUBSCRIBED") {
          failed = false;
          if (subscribed) reload(true);
          subscribed = true;
        } else {
          failed = true;
          setStatus("error");
        }
      });
    reload(revision > 0);
    return () => {
      active = false;
      db.removeChannel(channel);
    };
  }, [id, revision, append]);
  useEffect(() => {
    if (!db || !chat.last || status !== "ready" || latest >= chat.last.id)
      return;
    let active = true;
    cache
      .load(chat)
      .then((rows) => {
        if (active) setList((old) => mergeMessages(old, rows));
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [chat.last?.id, status, latest]);
  async function earlier() {
    setStatus("paging");
    try {
      const page = await history(id, list[0].id);
      setList((old) => mergeMessages(page, old));
      setMore(page.length === historySize);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }
  return db
    ? {
        list,
        status,
        more,
        earlier,
        append,
        retry: () => setRevision((x) => x + 1),
      }
    : { list: chat.messages, status: "ready" };
}
