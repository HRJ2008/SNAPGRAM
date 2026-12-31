import { useState } from "react";
import { Copy, Search } from "lucide-react";
import {
  findUser,
  validUsername,
  searchUsername,
  usernameHint,
} from "./contacts";
import { useApp, Avatar, IconButton } from "../../ui";
import { db } from "../../lib/supabase";
export function Profile({ profile, update }) {
  const { t, user } = useApp();
  const [notice, setNotice] = useState("");
  const [name, setName] = useState(profile.display_name);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await update({
        display_name: name.trim(),
        about: e.currentTarget.elements.about.value.trim(),
      });
    } catch {
      setNotice(t("Could not save changes.", "बदलाव सेव नहीं हुए।"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack profile-form" onSubmit={submit}>
      <div className="profile-summary">
        <Avatar name={name.trim() || "?"} />
        <strong>{name.trim() || profile.display_name}</strong>
        {db && <span>{user.email}</span>}
      </div>
      {db && (
        <div>
          {t("Your username", "आपका यूज़रनेम")}
          <div className="id-line">
            <code>@{profile.snapgram_id}</code>
            <IconButton
              label={t("Copy username", "यूज़रनेम कॉपी करें")}
              icon={Copy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(profile.snapgram_id);
                  setNotice(t("Copied", "कॉपी किया"));
                } catch {
                  setNotice(
                    t(
                      "Select the username and copy it manually.",
                      "यूज़रनेम चुनकर कॉपी करें।",
                    ),
                  );
                }
              }}
            />
          </div>
        </div>
      )}
      <label>
        {t("Display name", "नाम")}
        <input
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        {t("About", "परिचय")}
        <textarea
          rows="2"
          name="about"
          maxLength={160}
          defaultValue={profile.about}
        />
      </label>
      {!db && (
        <p>{t("Saved in this browser only", "केवल इस ब्राउज़र में सेव होगी")}</p>
      )}
      {notice && <span role="status">{notice}</span>}
      <button className="primary" disabled={busy || !name.trim()}>
        {t("Save changes", "बदलाव सेव करें")}
      </button>
    </form>
  );
}
export function IdSearch({ create, ownId, value, onChange }) {
  const { t } = useApp();
  const [match, setMatch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = searchUsername(value);
  const self = id.toLowerCase() === ownId.toLowerCase();
  async function submit(event) {
    event.preventDefault();
    if (!validUsername(id) || self || busy) return;
    setError("");
    setBusy(true);
    try {
      if (match) {
        await create(match.snapgram_id);
        return;
      }
      const person = await findUser(id);
      if (person) setMatch(person);
      else
        setError(
          t("No one found with that username.", "इस यूज़रनेम से कोई नहीं मिला।"),
        );
    } catch {
      setError(
        t("Couldn’t connect. Please try again.", "कनेक्शन नहीं हुआ। फिर कोशिश करें।"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      {onChange && (
        <label>
          {t("Username", "यूज़रनेम")}
          <input
            required
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            readOnly={busy}
            placeholder="@Harsh_01"
            value={value}
            onChange={(e) => {
              setMatch(null);
              setError("");
              onChange(e.target.value);
            }}
          />
        </label>
      )}
      {match && (
        <div className="inline" role="status">
          <Avatar name={match.display_name} />
          <div className="cell">
            <strong>{match.display_name}</strong>
            <span>@{match.snapgram_id}</span>
          </div>
        </div>
      )}
      {self ? (
        <p role="status">{t("This is your username.", "यह आपका यूज़रनेम है।")}</p>
      ) : id && !validUsername(id) ? (
        <p role="status">{usernameHint(t)}</p>
      ) : (
        error && <span role="alert">{error}</span>
      )}
      {!self && (
        <button
          className={onChange || match ? "primary" : "secondary"}
          disabled={!validUsername(id) || busy}
        >
          {!match && <Search size={18} />}
          {match
            ? t("Start chat", "चैट शुरू करें")
            : t("Search by username", "यूज़रनेम से खोजें")}
        </button>
      )}
    </form>
  );
}

export function NewChat({ create, ownId }) {
  const { t } = useApp();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (db)
    return (
      <IdSearch
        create={create}
        ownId={ownId}
        value={value}
        onChange={setValue}
      />
    );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await create(value.trim());
    } catch {
      setError(t("Unable to save chat.", "चैट सेव नहीं हुई।"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        {t(
          "Create a conversation on this device. No one else will receive your messages.",
          "इस डिवाइस पर चैट बनाएँ। किसी और को आपके मैसेज नहीं मिलेंगे।",
        )}
      </p>
      <label>
        {t("Conversation name", "चैट का नाम")}
        <input
          required
          maxLength={60}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {error && <span role="alert">{error}</span>}
      <button className="primary" disabled={!value.trim() || busy}>
        {t("Start chat", "चैट शुरू करें")}
      </button>
    </form>
  );
}
