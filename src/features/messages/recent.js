import { history, historySize } from "./messages.js";

// Owned by one mounted inbox. No message data is persisted to browser storage.
export function recentPages(fetchPage = history) {
  const pages = new Map();
  const pending = new Map();
  const groups = new Map();
  const visits = new Map();
  function visit(id) {
    const count = visits.get(id) ?? 0;
    visits.delete(id);
    visits.set(id, count + 1);
    if (visits.size > 32) visits.delete(visits.keys().next().value);
  }
  function contacts(id, fetchContacts) {
    const cached = groups.get(id);
    if (cached && cached.until > Date.now()) return cached.request;
    const request = fetchContacts(id).catch((error) => {
      groups.delete(id);
      throw error;
    });
    groups.set(id, { request, until: Date.now() + 60000 });
    if (groups.size > 8) groups.delete(groups.keys().next().value);
    return request;
  }
  let disposed = false;
  let timer;
  function put(id, rows) {
    if (disposed) return;
    pages.delete(id);
    pages.set(id, rows.slice(-historySize));
    if (pages.size > 8) pages.delete(pages.keys().next().value);
  }
  function load(chat, force = false) {
    const id = chat.chat_id;
    if (disposed) return Promise.resolve([]);
    const cached = pages.get(id);
    if (!force && cached && (cached.at(-1)?.id ?? 0) >= (chat.last?.id ?? 0)) {
      put(id, cached);
      return Promise.resolve(cached);
    }
    if (!force && pending.has(id)) return pending.get(id);
    const request = fetchPage(id)
      .then((rows) => {
        if (
          pending.get(id) === request &&
          (rows.at(-1)?.id ?? 0) >= (pages.get(id)?.at(-1)?.id ?? 0)
        )
          put(id, rows);
        return rows;
      })
      .finally(() => {
        if (pending.get(id) === request) pending.delete(id);
      });
    pending.set(id, request);
    return request;
  }
  function cancel() {
    clearTimeout(timer);
  }
  function warm(chat) {
    cancel();
    if (
      !chat?.last ||
      chat.blocked ||
      document.hidden ||
      navigator.connection?.saveData ||
      /2g/.test(navigator.connection?.effectiveType)
    )
      return;
    timer = setTimeout(() => {
      if (!disposed && !document.hidden && !pending.size)
        load(chat).catch(() => {});
    }, 180);
  }
  return {
    put,
    load,
    warm,
    cancel,
    contacts,
    visit,
    frequent: (id) => visits.get(id) > 1,
    peek: (id) => pages.get(id),
    remove(id) {
      groups.delete(id);
      visits.delete(id);
      pages.delete(id);
      pending.delete(id);
      cancel();
    },
    invalidate() {
      pages.clear();
      pending.clear();
      groups.clear();
      cancel();
    },
    clear() {
      disposed = true;
      groups.clear();
      visits.clear();
      cancel();
      pages.clear();
      pending.clear();
    },
  };
}
