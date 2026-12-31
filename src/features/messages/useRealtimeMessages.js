import { useEffect, useRef, useState, useCallback } from "react";
import { db, query } from "../../lib/supabase";
import { history, historySize, mergeMessages } from "./messages";

export function useRealtimeMessages(chat, cache, covered) {
  const id = chat.chat_id;
  const [list, setList] = useState(() => cache.peek(id) ?? []);
  const [status, setStatus] = useState(list.length ? "ready" : "loading");
  const [more, setMore] = useState(false);
  const [revision, retry] = useState(0);
  const loaded = useRef(list);
  loaded.current = list;
  const latest = list.at(-1)?.id;
  const current = useRef(chat);
  current.current = chat;
  const generation = useRef(0),
    resume = useRef();
  const append = useCallback(
    (m) =>
      setList((old) =>
        old.length && m.id < old[0].id && m.revision > 0
          ? old
          : mergeMessages(old, [m]),
      ),
    [],
  );
  useEffect(() => {
    if (db && list.length) cache.put(id, list);
  }, [list, id]);
  useEffect(() => {
    if (covered || !db || !chat.unread || !latest || latest !== chat.last?.id)
      return;
    const seen = () => {
      if (!document.hidden)
        query(db.rpc("mark_read", { target: id, seen: latest })).catch(() =>
          setStatus("error"),
        );
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [id, chat.unread, chat.last?.id, latest, revision, covered]);
  useEffect(() => {
    if (!db) return;
    let active = true,
      failed = false,
      timeout,
      catchup,
      loading = false,
      again = false;
    const changes = new Set();
    async function reload(force = true) {
      if (!active) return;
      if (loading) {
        again = true;
        return;
      }
      loading = true;
      const turn = ++generation.current;
      try {
        const oldest = loaded.current[0]?.id;
        const rows = [...(await cache.load(current.current, force))];
        let hasEarlier = rows.length === historySize;
        // Reload edited pages that were open before disconnect. Bound catch-up for long absences.
        while (
          force &&
          active &&
          hasEarlier &&
          oldest &&
          rows[0].id > oldest &&
          rows.length < 600
        ) {
          const page = await history(id, rows[0].id);
          if (page.length && page.at(-1).id >= rows[0].id) break;
          rows.unshift(...page);
          hasEarlier = page.length === historySize;
        }
        if (!active || turn !== generation.current) return;
        // Re-establish a contiguous cursor. Keep inserts that arrived during this request.
        const refreshed = new Set(rows.map((m) => m.id));
        setList((old) =>
          mergeMessages(
            force
              ? old.filter(
                  (m) =>
                    refreshed.has(m.id) || m.id > (rows.at(-1)?.id ?? Infinity),
                )
              : old,
            rows,
          ),
        );
        setMore(hasEarlier);
        setStatus(failed ? "error" : "ready");
      } catch {
        if (active) setStatus("error");
      } finally {
        loading = false;
        if (again && active) {
          again = false;
          reload();
        }
      }
    }
    async function fetchChanges() {
      timeout = null;
      const ids = [...changes];
      changes.clear();
      if (ids.length > 60) return reload();
      try {
        const rows = await query(
          db.from("messages").select("*").eq("chat_id", id).in("id", ids),
        );
        if (active)
          setList((old) =>
            mergeMessages(
              old,
              rows.filter(
                (m) => !old.length || m.id >= old[0].id || !m.revision,
              ),
            ),
          );
      } catch {
        if (active) setStatus("error");
      }
    }
    const online = () => {
      clearTimeout(catchup);
      catchup = setTimeout(() => reload(), 160);
    };
    const visible = () => {
      if (!document.hidden) online();
    };
    resume.current = online;
    cache.visit(id);
    cache.cancel();
    const channel = db
      .channel("history:" + id, { config: { private: true } })
      .on("broadcast", { event: "changed" }, ({ payload }) => {
        if (!active || !Number.isSafeInteger(payload?.id)) return;
        changes.add(payload.id);
        timeout ??= setTimeout(fetchChanges, 65);
      })
      .subscribe((state) => {
        if (!active) return;
        failed = state !== "SUBSCRIBED";
        if (failed) setStatus("error");
        else online();
      });
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    reload(revision > 0);
    return () => {
      active = false;
      generation.current++;
      clearTimeout(timeout);
      clearTimeout(catchup);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
      db.removeChannel(channel);
    };
  }, [id, revision]);
  useEffect(() => {
    if (db && status === "ready" && chat.last?.id > (latest ?? 0))
      resume.current?.();
  }, [chat.last?.id, latest, status]);
  async function earlier() {
    const turn = generation.current;
    setStatus("paging");
    try {
      const page = await history(id, list[0].id);
      if (turn !== generation.current) return;
      setList((old) => mergeMessages(page, old));
      setMore(page.length === historySize);
      setStatus("ready");
    } catch {
      if (turn === generation.current) setStatus("error");
    }
  }
  return db
    ? { list, status, more, earlier, append, retry: () => retry((n) => n + 1) }
    : { list: chat.messages, status: "ready" };
}
