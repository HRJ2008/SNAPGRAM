import { useState } from "react";
import { Pencil, Plus, Trash2, Zap } from "lucide-react";
import { useApp, read, save, IconButton } from "../../ui";
import { Sheet } from "../messages/Media";

// Templates are explicit user saves, scoped to this account on this device.
export function QuickReplies({ insert, close, initial = "" }) {
  const { user, t } = useApp();
  const key = "shortcuts:" + user.id;
  const [items, setItems] = useState(() => read(key, []));
  const [filter, setFilter] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [remove, setRemove] = useState(null);
  const [error, setError] = useState("");
  const examples = [
    {
      name: "thanks",
      body: t(
        "Thank you! I’ll get back to you shortly.",
        "धन्यवाद! मैं जल्द ही आपसे संपर्क करूँगा।",
      ),
    },
    {
      name: "meeting",
      body: t(
        "I’m in a meeting. Can I call you afterwards?",
        "मैं मीटिंग में हूँ। क्या मैं बाद में कॉल करूँ?",
      ),
    },
    {
      name: "onmyway",
      body: t(
        "On my way. I’ll message you when I arrive.",
        "रास्ते में हूँ। पहुँचकर मैसेज करूँगा।",
      ),
    },
  ];
  const rows = [
    ...items,
    ...examples.filter((e) => !items.some((i) => i.name === e.name)),
  ];
  const query = filter.toLowerCase().trim().replace(/^\//, "");
  const matches = rows.filter(
    (r) => r.name.includes(query) || r.body.toLowerCase().includes(query),
  );
  const back = () => {
    setError("");
    if (editing) setEditing(null);
    else if (remove) setRemove(null);
    else close();
  };
  function persist(next) {
    if (!save(key, next)) {
      setError(t("Couldn’t save on this device.", "इस डिवाइस पर सेव नहीं हुआ।"));
      return;
    }
    setItems(next);
    setFilter("");
    back();
  }
  function submit(e) {
    e.preventDefault();
    const name = editing.name.trim().replace(/^\//, "").toLowerCase();
    const body = editing.body.trim();
    if (!/^[\p{L}\p{M}\p{N}_-]{1,24}$/u.test(name) || !body)
      return setError(
        t(
          "Use a shortcut without spaces and enter a message.",
          "बिना स्पेस का शॉर्टकट और मैसेज डालें।",
        ),
      );
    if (rows.some((r) => r.name === name && r.name !== editing.original))
      return setError(t("That shortcut already exists.", "यह शॉर्टकट पहले से है।"));
    persist([
      { name, body },
      ...items.filter((r) => r.name !== editing.original),
    ]);
  }
  return (
    <Sheet
      title={
        editing
          ? t("Save quick reply", "जवाब सेव करें")
          : remove
            ? t("Delete quick reply?", "जवाब हटाएँ?")
            : t("Quick replies", "तुरंत जवाब")
      }
      close={back}
    >
      {editing ? (
        <form className="stack" onSubmit={submit}>
          <label>
            {t("Shortcut", "शॉर्टकट")}
            <input
              autoFocus
              autoCapitalize="none"
              autoComplete="off"
              required
              maxLength={25}
              placeholder="/hours"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <label>
            {t("Reply text", "जवाब का टेक्स्ट")}
            <textarea
              required
              maxLength={4000}
              rows={4}
              value={editing.body}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
            />
          </label>
          <small>
            {t(
              "Saved on this device for your account.",
              "आपके खाते के लिए इसी डिवाइस पर सेव होगा।",
            )}
          </small>
          <button className="primary">{t("Save reply", "जवाब सेव करें")}</button>
        </form>
      ) : remove ? (
        <>
          <p>
            /{remove.name} · {remove.body}
          </p>
          <button
            className="row danger"
            onClick={() => persist(items.filter((i) => i.name !== remove.name))}
          >
            <Trash2 />
            {t("Delete reply", "जवाब हटाएँ")}
          </button>
        </>
      ) : (
        <>
          <input
            type="search"
            placeholder={t("Search replies", "जवाब खोजें")}
            aria-label={t("Search replies", "जवाब खोजें")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            className="inline link"
            onClick={() => setEditing({ name: query, body: "" })}
          >
            <Plus />
            {t("New quick reply", "नया जवाब बनाएँ")}
          </button>
          <div className="shortcut-list">
            {matches.map((row) => (
              <div className="inline" key={row.name}>
                <button
                  type="button"
                  className="shortcut"
                  onClick={() => insert(row.body)}
                >
                  <strong>
                    <Zap size={15} /> /{row.name}
                  </strong>
                  <span>{row.body}</span>
                </button>
                <IconButton
                  icon={Pencil}
                  label={t("Edit", "बदलें") + " /" + row.name}
                  onClick={() => setEditing({ ...row, original: row.name })}
                />
                {items.includes(row) && (
                  <IconButton
                    icon={Trash2}
                    label={t("Delete", "हटाएँ") + " /" + row.name}
                    onClick={() => setRemove(row)}
                  />
                )}
              </div>
            ))}
            {!matches.length && (
              <p>{t("No matching replies", "कोई जवाब नहीं मिला")}</p>
            )}
          </div>
          <small>
            {t(
              "Type / in a chat to use a shortcut. Review your message before sending.",
              "चैट में शॉर्टकट के लिए / लिखें। भेजने से पहले मैसेज जाँचें।",
            )}
          </small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  );
}
