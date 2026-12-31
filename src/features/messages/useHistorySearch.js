import { useState, useEffect, useRef } from "react";
import { db, query } from "../../lib/supabase";
import { mergeMessages, historySize } from "./messages";
import { live } from "./chatTools";

export function useExpiry(rows) {
  const [tick, refresh] = useState(0);
  useEffect(() => {
    const now = Date.now();
    let first = Infinity;
    for (const row of rows) {
      const expiry = Date.parse(row.expires_at);
      if (expiry > now) first = Math.min(first, expiry);
    }
    if (!Number.isFinite(first)) return;
    const timer = setTimeout(() => refresh((n) => n + 1), first - now + 20);
    return () => clearTimeout(timer);
  }, [rows, tick]);
}
export function useHistorySearch(chat, search, history) {
  const term = search?.trim() || "";
  const [page, setPage] = useState({ list: [] });
  const generation = useRef(0);
  const [attempt, retry] = useState(0);
  async function load(older = null) {
    const current = ++generation.current;
    setPage((old) => ({ ...old, status: older ? "paging" : "loading" }));
    try {
      const rows = await query(
        db.rpc("search_history", { target: chat.chat_id, term, older }),
      );
      if (current !== generation.current) return;
      setPage((old) => ({
        term,
        status: "ready",
        more: rows.length === historySize,
        list: mergeMessages(rows, older ? old.list : []),
      }));
    } catch {
      if (current === generation.current)
        setPage((old) => ({ ...old, term, status: "error" }));
    }
  }
  useEffect(() => {
    if (!db || !term) return;
    const timer = setTimeout(() => load(), 300);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [chat.chat_id, term, attempt, chat.content_version, chat.last?.id]);
  useExpiry(page.list);
  if (!db || !term) return history;
  if (page.term !== term) return { list: [], status: "loading" };
  const byID = new Map(history.list.map((m) => [m.id, m]));
  const list = page.list
    .map((m) => (byID.get(m.id)?.revision >= m.revision ? byID.get(m.id) : m))
    .filter(
      (m) =>
        !m.deleted_at &&
        live(m) &&
        m.body.toLowerCase().includes(term.toLowerCase()),
    );
  return {
    ...page,
    list,
    earlier: () => load(page.list[0]?.id),
    retry: () => retry((n) => n + 1),
  };
}
