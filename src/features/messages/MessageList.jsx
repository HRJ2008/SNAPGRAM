import { useLayoutEffect, useRef, Fragment } from "react";
import { useApp } from "../../ui";
export default function MessageList({
  history,
  search,
  checked,
  toggle,
  members,
}) {
  const { user, t, settings } = useApp();
  const { list, more, earlier, status, retry } = history;
  const view = useRef(null);
  const bottom = useRef(true);
  const previous = useRef(0);
  const rows = search
    ? list.filter((m) =>
        m.body.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : list;
  useLayoutEffect(() => {
    const el = view.current;
    if (previous.current) {
      el.scrollTop = el.scrollHeight - previous.current;
      previous.current = 0;
    } else if (bottom.current || rows.at(-1)?.sender_id === user.id || search)
      el.scrollTop = el.scrollHeight;
  }, [rows.at(-1)?.id, search, rows[0]?.id]);
  return (
    <div
      className="messages"
      tabIndex={0}
      ref={view}
      onScroll={(e) => {
        const el = e.currentTarget;
        bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
      }}
    >
      {status === "error" && (
        <button className="alert" onClick={retry}>
          {t("Chat sync issue · Retry", "सिंक में समस्या · फिर कोशिश करें")}
        </button>
      )}
      {more && (
        <button
          className="secondary"
          disabled={status === "paging"}
          onClick={() => {
            previous.current =
              view.current.scrollHeight - view.current.scrollTop;
            earlier();
          }}
        >
          {t("Load earlier messages", "पुराने मैसेज लोड करें")}
        </button>
      )}
      {!rows.length && (
        <div className="empty">
          {status === "loading"
            ? null
            : search
              ? t("No matches in loaded messages", "लोड किए मैसेज में कुछ नहीं मिला")
              : status === "ready"
                ? t("No messages yet. Say hello!", "अभी कोई मैसेज नहीं। नमस्ते कहें!")
                : ""}
        </div>
      )}
      <div
        role="log"
        aria-label={t("Messages", "मैसेज")}
        aria-relevant="additions"
      >
        {rows.map((m, i) => {
          const d = new Date(m.created_at);
          const day = d.toDateString();
          const mine = m.sender_id === user.id;
          const single =
            settings.emoji &&
            /^\p{Extended_Pictographic}\uFE0F?$/u.test(m.body);
          const Bubble = checked ? "button" : "div";
          return (
            <Fragment key={m.id}>
              {(!i ||
                new Date(rows[i - 1].created_at).toDateString() !== day) && (
                <div className="day">
                  {day === new Date().toDateString()
                    ? t("Today", "आज")
                    : d.toLocaleDateString(settings.lang, {
                        dateStyle: "medium",
                      })}
                </div>
              )}
              <Bubble
                className={"bubble" + (mine ? " mine" : "")}
                aria-pressed={checked ? checked.includes(m.id) : undefined}
                onClick={checked ? () => toggle(m.id) : undefined}
              >
                {members && !mine && (
                  <strong className="author">
                    {members[m.sender_id] || t("Member", "सदस्य")}
                  </strong>
                )}
                {mine && <span className="sr">{t("You", "आप")}</span>}
                <span dir="auto" className={single ? "single" : ""}>
                  {m.body}
                </span>
                <time dateTime={m.created_at}>
                  {d.toLocaleTimeString(settings.lang, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </Bubble>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
