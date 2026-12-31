import { useEffect, useRef, useState } from "react";
import { Smile, X, Check, Paperclip, Mic, Zap, Camera } from "lucide-react";
import { isAndroid } from "../../lib/platform";
import { QuickReplies } from "../android/QuickReplies";
import { useAndroidBack } from "../../lib/androidBack";
import { useApp, IconButton } from "../../ui";

const emoji = [
  "😊",
  "😂",
  "😍",
  "🤩",
  "😅",
  "😎",
  "🥳",
  "🤗",
  "❤️",
  "👍",
  "🙌",
  "🙏",
  "🎉",
  "🔥",
  "✨",
  "🌿",
];
export default function MessageComposer({
  send,
  drafts,
  id,
  context,
  cancel,
  signal,
  attach,
  record,
  camera,
}) {
  const { t } = useApp();
  const input = useRef(null);
  const editing = context?.kind === "edit";
  const [text, setText] = useState(
    editing ? context.message.body : drafts.get(id) || "",
  );
  const [picker, show] = useState(false);
  useAndroidBack(picker, () => show(false), 3);
  const [busy, setBusy] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const shortcut =
    isAndroid && !editing && /^\/[\p{L}\p{M}\p{N}_-]{0,24}$/u.test(text);
  function openReplies() {
    show(false);
    setShortcuts(true);
  }
  function insert(body) {
    update(shortcut || !text.trim() ? body : text + " " + body);
    setShortcuts(false);
    requestAnimationFrame(() => input.current?.focus());
  }
  const [error, setError] = useState(false);
  useEffect(() => {
    if ((isAndroid && context) || matchMedia("(pointer:fine)").matches)
      input.current.focus();
  }, []);
  function update(value) {
    setText(value);
    if (!editing) {
      drafts.set(id, value);
      signal(Boolean(value.trim()));
    }
    setError(false);
  }
  async function submit(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    show(false);
    try {
      signal(false);
      if (!editing) drafts.delete(id);
      await send(text.trim());
      setText("");
      setError(false);
    } catch {
      if (!editing) drafts.set(id, text);
      setError(true);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }
  const form = (
    <form
      className="composer"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (!picker && context) cancel();
          show(false);
          input.current.focus();
        }
      }}
    >
      {context && (
        <div className="inline replying">
          <div className="cell">
            <strong>
              {editing ? t("Edit message", "मैसेज बदलें") : t("Reply", "जवाब दें")}
            </strong>
            <span>{context.message.body}</span>
          </div>
          <IconButton icon={X} label={t("Cancel", "रद्द करें")} onClick={cancel} />
        </div>
      )}
      {error && (
        <p role="alert">
          {t(
            "Message not saved. Please retry.",
            "मैसेज सेव नहीं हुआ। फिर कोशिश करें।",
          )}
        </p>
      )}
      {shortcut && (
        <button type="button" className="reply-hint" onClick={openReplies}>
          <Zap size={18} />
          {t("Quick replies", "तुरंत जवाब")} <b>{text}</b>
        </button>
      )}
      <div className="compose-row">
        {isAndroid && !editing && !text.trim() && (
          <IconButton
            className="icon shortcut-key"
            icon={Zap}
            label={t("Quick replies", "तुरंत जवाब")}
            onClick={openReplies}
          />
        )}
        {isAndroid && camera && !editing && !text.trim() && (
          <IconButton
            className="icon camera-key"
            icon={Camera}
            label={t("Camera", "कैमरा")}
            onClick={() => {
              show(false);
              camera();
            }}
          />
        )}
        {attach && !editing && (
          <IconButton
            className="icon attach"
            icon={Paperclip}
            label={t("Attach", "अटैच करें")}
            onClick={() => {
              show(false);
              attach(text);
            }}
          />
        )}
        <IconButton
          icon={Smile}
          label={t("Emoji", "इमोजी")}
          aria-expanded={picker}
          onClick={() => show(!picker)}
        />
        {picker && (
          <div className="picker">
            {emoji.map((value) => (
              <button
                type="button"
                key={value}
                disabled={text.length + value.length > 4000}
                onClick={() => {
                  update(text + value);
                  show(false);
                  input.current.focus();
                }}
              >
                {value}
              </button>
            ))}
          </div>
        )}
        <textarea
          rows={1}
          maxLength={4000}
          ref={input}
          aria-label={t("Message", "मैसेज")}
          placeholder={t("Message", "मैसेज")}
          value={text}
          readOnly={busy}
          onBlur={() => signal(false)}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              (!isAndroid || e.ctrlKey) &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            )
              submit(e);
          }}
        />
        {record && !editing && !text.trim() && (
          <IconButton
            className="icon voice-shortcut"
            label={t("Voice message", "वॉइस मैसेज")}
            onClick={() => {
              show(false);
              record();
            }}
            icon={Mic}
          />
        )}
        <button
          type="submit"
          className="send"
          onMouseDown={(event) => event.preventDefault()}
          aria-label={editing ? t("Save edit", "बदलाव सेव करें") : t("Send", "भेजें")}
          disabled={!text.trim() || busy}
        >
          {editing ? (
            <Check />
          ) : (
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M4.9 4.2 20.6 11a1.1 1.1 0 0 1 0 2L4.9 19.8A1.35 1.35 0 0 1 3 18.55V13.3L12 12 3 10.7V5.45A1.35 1.35 0 0 1 4.9 4.2Z"
              />
            </svg>
          )}
        </button>
      </div>
    </form>
  );
  return (
    <>
      {isAndroid && shortcuts && (
        <QuickReplies
          initial={shortcut ? text.slice(1) : ""}
          close={() => setShortcuts(false)}
          insert={insert}
        />
      )}
      {form}
    </>
  );
}
