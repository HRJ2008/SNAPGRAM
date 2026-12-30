import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { inbox } from "../chats/chats";
import { useApp, Brand } from "../../ui";
import {
  completeProfile,
  getProfile,
  validUsername,
  usernameHint,
} from "./contacts";

export default function ProfileSetup({ children, pending, loading }) {
  const { user, leave, t } = useApp();
  const [initial, setInitial] = useState(null);
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, retry] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([getProfile(user.id), inbox().catch(() => null)])
      .then(([row, rows]) => {
        if (!active) return;
        // A removed account can still have a cached browser session.
        if (!row) return leave();
        setInitial(rows);
        setProfile(row);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [user.id, revision]);

  if (pending || (!failed && !profile)) return loading;
  if (validUsername(profile?.snapgram_id)) return children(profile, initial);
  return (
    <div className="welcome">
      <header className="mast">
        <Brand />
        <button className="link" onClick={leave}>
          {t("Sign out", "साइन आउट")}
        </button>
      </header>
      <main className="setup">
        {failed ? (
          <div className="stack">
            <p role="alert">
              {t("Couldn’t load your profile.", "प्रोफ़ाइल लोड नहीं हुई।")}
            </p>
            <button
              className="primary"
              onClick={() => {
                setFailed(false);
                retry((n) => n + 1);
              }}
            >
              {t("Retry", "फिर कोशिश करें")}
            </button>
          </div>
        ) : (
          <SetupForm profile={profile} onSave={setProfile} />
        )}
      </main>
    </div>
  );
}

function SetupForm({ profile, onSave }) {
  const { t, user } = useApp();
  const [name, setName] = useState(
    !profile.snapgram_id && profile.display_name === "Snapgram"
      ? String(user.user_metadata?.full_name || "").slice(0, 60)
      : profile.display_name,
  );
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = validUsername(id);
  async function submit(event) {
    event.preventDefault();
    if (busy || !valid || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      onSave(await completeProfile(name.trim(), id));
    } catch (err) {
      if (err.code === "23505") {
        setError(
          t(
            "That username is taken. Choose another.",
            "यह यूज़रनेम पहले से लिया गया है। दूसरा चुनें।",
          ),
        );
      } else {
        // A retry after a lost response or setup in another tab.
        const saved = await getProfile(user.id).catch(() => null);
        if (validUsername(saved?.snapgram_id)) onSave(saved);
        else
          setError(
            t(
              "Couldn’t save your profile. Try again.",
              "प्रोफ़ाइल सेव नहीं हुई। फिर कोशिश करें।",
            ),
          );
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <div>
        <h1>
          {profile.snapgram_id
            ? t("Choose a username", "यूज़रनेम चुनें")
            : t("Set up your profile", "अपनी प्रोफ़ाइल बनाएँ")}
        </h1>
        <p>
          {profile.snapgram_id
            ? t(
                "Your username will replace your numeric ID. Your chats will stay here.",
                "नया यूज़रनेम आपकी पुरानी नंबर वाली आईडी की जगह लेगा। आपकी चैट सुरक्षित रहेंगी।",
              )
            : t(
                "Friends can find you by your username.",
                "दोस्त आपके यूज़रनेम से आपको ढूँढ सकते हैं।",
              )}
        </p>
      </div>
      <label>
        {t("Display name", "नाम")}
        <input
          required
          autoComplete="nickname"
          maxLength={60}
          readOnly={busy}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div>
        <label>
          {t("Username", "यूज़रनेम")}
          <input
            required
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            aria-describedby="id-hint"
            placeholder="Harsh_01"
            readOnly={busy}
            value={id}
            aria-invalid={!!id && !valid}
            onChange={(e) => {
              setId(e.target.value);
              setError("");
            }}
          />
        </label>
        <p id="id-hint" className="small">
          {usernameHint(t)}{" "}
          {t("You can’t change it later.", "बाद में इसे नहीं बदल सकते।")}
        </p>
      </div>
      {error && <span role="alert">{error}</span>}
      <button className="primary" disabled={busy || !name.trim() || !valid}>
        {busy
          ? t("Saving…", "सेव हो रहा है…")
          : t("Continue to chats", "चैट पर जाएँ")}
        <ArrowRight size={20} />
      </button>
    </form>
  );
}
