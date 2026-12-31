import { useEffect, useRef, useState } from "react";
import {
  X,
  Copy,
  Reply,
  Forward,
  Pencil,
  Trash2,
  Star,
  ChevronLeft,
  Pin,
  PinOff,
  Info,
  Check,
  CheckCheck,
} from "lucide-react";
import { isAndroid } from "../../lib/platform";
import { useApp, IconButton } from "../../ui";
import { starMessages } from "../chats/actions";

export default function MessageActions({
  pinned,
  pin,
  message,
  close,
  compose,
  change,
  contacts,
  forward,
  more,
  loadMore,
  paging,
  blocked,
  encrypted,
  signals,
  members,
}) {
  const { t, user, settings } = useApp();
  const dialog = useRef(null);
  const [page, setPage] = useState("actions");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [term, setTerm] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await action();
      close();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const mine = message.sender_id === user.id;
  const title =
    page === "info"
      ? t("Message info", "मैसेज की जानकारी")
      : page === "delete"
        ? t("Delete for everyone", "सभी के लिए हटाएँ")
        : page === "forward"
          ? t("Forward to", "आगे भेजें")
          : t("Message actions", "मैसेज के विकल्प");
  const actions = [
    !blocked &&
      !encrypted && [Reply, t("Reply", "जवाब दें"), () => compose("reply")],
    isAndroid &&
      mine && [
        Info,
        t("Message info", "मैसेज की जानकारी"),
        () => setPage("info"),
      ],
    !message.envelope && [
      Copy,
      t("Copy", "कॉपी करें"),
      () => run(() => navigator.clipboard.writeText(message.body)),
    ],
    !message.attachment &&
      !message.envelope &&
      !encrypted &&
      !message.expires_at && [
        Forward,
        t("Forward", "आगे भेजें"),
        () => setPage("forward"),
      ],
    !message.expires_at &&
      !message.attachment?.once && [
        pinned ? PinOff : Pin,
        pinned ? t("Unpin", "पिन हटाएँ") : t("Pin for me", "मेरे लिए पिन करें"),
        () => run(pin),
      ],
    !message.expires_at &&
      !message.attachment?.once && [
        Star,
        t("Star", "स्टार लगाएँ"),
        () => run(() => starMessages([message.id])),
      ],
    mine &&
      !blocked &&
      !message.envelope &&
      !encrypted &&
      !message.attachment && [Pencil, t("Edit", "बदलें"), () => compose("edit")],
    mine && [
      Trash2,
      t("Delete for everyone", "सभी के लिए हटाएँ"),
      () => setPage("delete"),
    ],
  ].filter(Boolean);
  return (
    <dialog
      ref={dialog}
      className="panel-dialog message-actions"
      aria-labelledby="action-title"
      onCancel={(event) => {
        if (isAndroid && page !== "actions") {
          event.preventDefault();
          setPage("actions");
        } else close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="panel">
        <div className="panel-head">
          {page !== "actions" && (
            <IconButton
              icon={ChevronLeft}
              label={t("Back", "वापस")}
              onClick={() => setPage("actions")}
            />
          )}
          <h2 id="action-title">{title}</h2>
          <IconButton icon={X} label={t("Close", "बंद करें")} onClick={close} />
        </div>
        <div className="panel-body">
          <p className="quote">{message.body}</p>
          {page === "info" && (
            <div className="receipts">
              <div>
                <Check size={20} />
                {t("Sent", "भेजा गया")}
                <time>
                  {new Date(message.created_at).toLocaleString(settings.lang)}
                </time>
              </div>
              {(members
                ? Object.entries(members).filter(([id]) => id !== user.id)
                : [[null, t("Recipient", "प्राप्तकर्ता")]]
              ).map(([id, label]) => {
                const row = id ? signals.receipts[id] : signals;
                const read = row?.seen >= message.id,
                  delivered = read || row?.delivered >= message.id;
                return (
                  <div key={id || "contact"}>
                    {delivered ? (
                      <CheckCheck
                        size={20}
                        className={read ? "ticks seen" : ""}
                      />
                    ) : (
                      <Check size={20} />
                    )}
                    {label}
                    <span>
                      {read
                        ? t("Read", "पढ़ा गया")
                        : delivered
                          ? t("Delivered", "पहुँचा")
                          : t("Unconfirmed", "पुष्टि बाकी है")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {page === "actions" && (
            <>
              {!blocked && (
                <div className="reactions">
                  {["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "🎉"].map(
                    (emoji) => (
                      <button
                        key={emoji}
                        disabled={busy}
                        aria-pressed={message.reactions?.[user.id] === emoji}
                        onClick={() =>
                          run(() => change(message, "react", emoji))
                        }
                      >
                        {emoji}
                      </button>
                    ),
                  )}
                </div>
              )}
              {actions.map(([Icon, name, action]) => (
                <button
                  className={"row" + (Icon === Trash2 ? " danger" : "")}
                  key={name}
                  disabled={busy}
                  onClick={action}
                >
                  <Icon size={19} />
                  {name}
                </button>
              ))}
            </>
          )}
          {page === "delete" && (
            <div className="stack">
              <p>
                {t(
                  "This will remove the message from this chat for everyone.",
                  "यह मैसेज सभी के लिए चैट से हट जाएगा।",
                )}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => run(() => change(message, "delete"))}
              >
                {title}
              </button>
            </div>
          )}
          {page === "forward" && (
            <>
              <input
                type="search"
                placeholder={t("Search chats", "चैट खोजें")}
                aria-label={t("Search chats", "चैट खोजें")}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
              {contacts
                .filter(
                  (c) =>
                    !c.blocked &&
                    c.peer.display_name
                      .toLowerCase()
                      .includes(term.toLowerCase()),
                )
                .map((c) => (
                  <button
                    className="row"
                    key={c.chat_id}
                    disabled={busy}
                    onClick={() => run(() => forward(c.chat_id, message.body))}
                  >
                    <Forward size={18} />
                    {c.peer.display_name}
                  </button>
                ))}
              {more && (
                <button className="link" disabled={paging} onClick={loadMore}>
                  {t("Load more chats", "और चैट लोड करें")}
                </button>
              )}
            </>
          )}
          {error && (
            <p role="alert">
              {t("Couldn’t complete this action.", "कार्रवाई पूरी नहीं हुई।")}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
