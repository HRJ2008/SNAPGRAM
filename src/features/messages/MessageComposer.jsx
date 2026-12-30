import { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";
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
export default function MessageComposer({ send, drafts, id }) {
  const { t } = useApp();
  const input = useRef(null);
  const [text, setText] = useState(drafts.get(id) || "");
  const [picker, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (matchMedia("(pointer:fine)").matches) input.current.focus();
  }, []);
  function update(value) {
    setText(value);
    drafts.set(id, value);
    setError(false);
  }
  async function submit(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    show(false);
    try {
      await send(text.trim());
      setText("");
      if (drafts.get(id) === text) drafts.delete(id);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }
  return (
    <form
      className="composer"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          show(false);
          input.current.focus();
        }
      }}
    >
      {error && (
        <p role="alert">
          {t(
            "Message not saved. Please retry.",
            "मैसेज सेव नहीं हुआ। फिर कोशिश करें।",
          )}
        </p>
      )}
      <div className="compose-row">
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
          placeholder={t("Type a message", "मैसेज लिखें")}
          value={text}
          readOnly={busy}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
              submit(e);
          }}
        />
        <button
          className="send"
          aria-label={t("Send", "भेजें")}
          disabled={!text.trim() || busy}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M4.9 4.2 20.6 11a1.1 1.1 0 0 1 0 2L4.9 19.8A1.35 1.35 0 0 1 3 18.55V13.3L12 12 3 10.7V5.45A1.35 1.35 0 0 1 4.9 4.2Z"
            />
          </svg>
        </button>
      </div>
    </form>
  );
}
