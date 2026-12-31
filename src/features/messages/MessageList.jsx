import { useLayoutEffect, useRef, useState } from "react";
import { useChatTouch } from "../android/useChatTouch";
import { isAndroid } from "../../lib/platform";
import {
  ArrowDown,
  Reply,
  Clock,
  Check,
  CheckCheck,
  Ellipsis,
  RotateCw,
  X,
} from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { EncryptedText } from "./Encryption";
import { SharedMedia } from "./Media";
import { useApp } from "../../ui";
export default function MessageList({
  history,
  search,
  checked,
  toggle,
  members,
  signals,
  actions,
  outbox,
  change,
  reply,
}) {
  const { user, t, settings } = useApp();
  const { list, more, earlier, status, retry } = history;
  const view = useRef(null);
  const bottom = useRef(true);
  const touch = useChatTouch();
  const [away, setAway] = useState(false);
  function jump() {
    bottom.current = true;
    if (virtual) windowed.scrollToIndex(rows.length - 1, { align: "end" });
    else view.current.scrollTop = view.current.scrollHeight;
    setAway(false);
  }
  const previous = useRef(0);
  const byId = new Map(list.map((m) => [m.id, m]));
  const rows = search
    ? list.filter((m) =>
        m.body.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : list;
  const virtual = rows.length > 90;
  const windowed = useVirtualizer({
    enabled: virtual,
    count: rows.length,
    getScrollElement: () => view.current,
    getItemKey: (i) => rows[i].id,
    estimateSize: () => 96,
    overscan: 10,
  });
  const slice = virtual ? windowed.getVirtualItems() : null;
  // Keep the newest message in sight when the keyboard or composer changes height.
  useLayoutEffect(() => {
    const el = view.current;
    const observer = new ResizeObserver(() => {
      if (bottom.current && !previous.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = view.current;
    if (previous.current) {
      el.scrollTop = el.scrollHeight - previous.current;
      previous.current = 0;
    } else if (bottom.current || rows.at(-1)?.sender_id === user.id || search) {
      if (virtual) windowed.scrollToIndex(rows.length - 1, { align: "end" });
      else el.scrollTop = el.scrollHeight;
    }
  }, [rows.at(-1)?.id, search, rows[0]?.id]);
  const timeline = (
    <div
      className="messages"
      tabIndex={0}
      ref={view}
      onScroll={(e) => {
        const el = e.currentTarget;
        bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
        if (isAndroid) setAway(!bottom.current);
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
              ? t("No matching messages", "कोई मैसेज नहीं मिला")
              : status === "ready"
                ? t("No messages yet. Say hello!", "अभी कोई मैसेज नहीं। नमस्ते कहें!")
                : ""}
        </div>
      )}
      <div
        role="log"
        aria-label={t("Messages", "मैसेज")}
        aria-relevant="additions"
        style={
          virtual
            ? {
                paddingTop: slice[0]?.start ?? 0,
                paddingBottom:
                  windowed.getTotalSize() - (slice.at(-1)?.end ?? 0),
              }
            : undefined
        }
      >
        {(slice || rows).map((entry, index) => {
          const i = virtual ? entry.index : index,
            m = rows[i];
          const d = new Date(m.created_at);
          const day = d.toDateString();
          const mine = m.sender_id === user.id;
          const single =
            settings.emoji &&
            /^\p{Extended_Pictographic}\uFE0F?$/u.test(m.body);
          const selectable =
            checked &&
            !m.pending &&
            !m.deleted_at &&
            !m.expires_at &&
            !m.attachment?.once;
          const Bubble = selectable ? "button" : "div";
          const canOpen = !checked && actions && !m.pending && !m.deleted_at;
          const seen = signals.seen >= m.id;
          const delivered = signals.delivered >= m.id;
          const Icon = m.pending
            ? Clock
            : seen || delivered
              ? CheckCheck
              : Check;
          const state = m.failed
            ? t("Failed", "विफल")
            : m.pending
              ? t("Sending", "भेज रहे हैं")
              : seen
                ? t("Seen", "देखा गया")
                : delivered
                  ? t("Delivered", "पहुँचा")
                  : t("Sent", "भेजा गया");
          const reactions = [...new Set(Object.values(m.reactions || {}))];
          return (
            <div
              key={m.id}
              data-index={i}
              style={{ display: "flow-root" }}
              ref={virtual ? windowed.measureElement : undefined}
            >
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
                onContextMenu={
                  canOpen
                    ? (event) => {
                        if (!matchMedia("(pointer: coarse)").matches) return;
                        event.preventDefault();
                        actions(m);
                      }
                    : undefined
                }
                {...(isAndroid && canOpen
                  ? touch(
                      m,
                      actions,
                      !m.envelope && !m.attachment?.once ? reply : null,
                    )
                  : {})}
                aria-pressed={selectable ? checked.includes(m.id) : undefined}
                onClick={selectable ? () => toggle(m.id) : undefined}
              >
                {canOpen && reply && (
                  <Reply aria-hidden className="swipe-reply" size={20} />
                )}
                {canOpen && (
                  <button
                    className="message-more"
                    aria-label={t("Message actions", "मैसेज के विकल्प")}
                    onClick={() => actions(m)}
                  >
                    <Ellipsis size={17} />
                  </button>
                )}
                {m.forwarded && (
                  <small className="forwarded">
                    {t("Forwarded", "आगे भेजा गया")}
                  </small>
                )}
                {m.reply_to && (
                  <span className="quote">
                    {byId.get(m.reply_to)?.body ??
                      t("Earlier message", "पुराना मैसेज")}
                  </span>
                )}
                {members && !mine && (
                  <strong className="author">
                    {members[m.sender_id] || t("Member", "सदस्य")}
                  </strong>
                )}
                {mine && <span className="sr">{t("You", "आप")}</span>}
                <span dir="auto" className={single ? "single" : ""}>
                  {m.envelope && !m.pending ? (
                    <EncryptedText message={m} />
                  ) : m.attachment && !m.deleted_at && !checked ? (
                    <SharedMedia message={m} mine={mine} />
                  ) : m.deleted_at ? (
                    <i>{t("Message deleted", "मैसेज हटा दिया गया")}</i>
                  ) : (
                    m.body
                  )}
                </span>
                <time dateTime={m.created_at}>
                  {m.expires_at && (
                    <span title={new Date(m.expires_at).toLocaleString()}>
                      ◷ {t("Disappearing", "गायब होगा")} ·{" "}
                    </span>
                  )}
                  {m.edited_at && !m.deleted_at
                    ? t("Edited · ", "बदला गया · ")
                    : ""}
                  {d.toLocaleTimeString(settings.lang, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                  {mine && actions && (
                    <Icon
                      size={16}
                      className={seen ? "ticks seen" : "ticks"}
                      role="img"
                      aria-label={state}
                    >
                      <title>{state}</title>
                    </Icon>
                  )}
                </time>
                {m.pending && !checked && (
                  <span className="pending-tools">
                    {m.failed && (
                      <button
                        aria-label={t("Retry", "फिर कोशिश करें")}
                        onClick={() => outbox.retry(m.id)}
                      >
                        <RotateCw size={15} />
                        {t("Retry", "फिर कोशिश करें")}
                      </button>
                    )}
                    {(m.failed || !!m.attempts || !navigator.onLine) && (
                      <button
                        aria-label={t(
                          "Discard pending message",
                          "लंबित मैसेज हटाएँ",
                        )}
                        onClick={() => outbox.discard(m.id)}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </span>
                )}
                {!!reactions.length && !checked && (
                  <span className="reaction-counts">
                    {reactions.map((emoji) => (
                      <button
                        key={emoji}
                        aria-pressed={m.reactions[user.id] === emoji}
                        onClick={() =>
                          change(m, "react", emoji).catch(() => actions(m))
                        }
                      >
                        {emoji}{" "}
                        {
                          Object.values(m.reactions).filter((e) => e === emoji)
                            .length
                        }
                      </button>
                    ))}
                  </span>
                )}
              </Bubble>
            </div>
          );
        })}
      </div>
    </div>
  );
  return (
    <>
      {timeline}
      {isAndroid && away && rows.length > 0 && (
        <div className="jump-anchor">
          <button
            type="button"
            onClick={jump}
            aria-label={t("Jump to latest", "नए मैसेज पर जाएँ")}
          >
            <ArrowDown size={21} />
          </button>
        </div>
      )}
    </>
  );
}
