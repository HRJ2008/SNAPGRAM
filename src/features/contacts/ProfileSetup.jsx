import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useApp, Brand } from "../../ui";
import { completeProfile, getProfile, validId } from "./contacts";

export default function ProfileSetup({ children }) {
  const { user, leave, t } = useApp();
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, retry] = useState(0);
  useEffect(() => {
    let active = true;
    getProfile(user.id)
      .then((row) => {
        if (!active) return;
        // A removed account can still have a cached browser session.
        if (!row) return leave();
        setProfile(row);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [user.id, revision]);

  if (profile?.snapgram_id) return children(profile);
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
        ) : profile ? (
          <SetupForm profile={profile} onSave={setProfile} />
        ) : (
          <p role="status">{t("Loading profile…", "प्रोफ़ाइल लोड हो रही है…")}</p>
        )}
      </main>
    </div>
  );
}

function SetupForm({ profile, onSave }) {
  const { t, user } = useApp();
  const [name, setName] = useState(
    profile.display_name === "Snapgram"
      ? String(user.user_metadata?.full_name || "").slice(0, 60)
      : profile.display_name,
  );
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = validId(id);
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
            "That ID is taken. Choose another.",
            "यह आईडी पहले से ली गई है। दूसरी चुनें।",
          ),
        );
      } else {
        // A retry after a lost response or setup in another tab.
        const saved = await getProfile(user.id).catch(() => null);
        if (saved?.snapgram_id) onSave(saved);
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
        <h1>{t("Set up your profile", "अपनी प्रोफ़ाइल बनाएँ")}</h1>
        <p>
          {t(
            "Friends can find you by your Snapgram ID.",
            "दोस्त आपकी Snapgram आईडी से आपको ढूँढ सकते हैं।",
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
          {t("Snapgram ID", "Snapgram आईडी")}
          <input
            required
            inputMode="numeric"
            autoComplete="off"
            aria-describedby="id-hint"
            placeholder="00123456"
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
          {t(
            "Choose 8–32 digits. You can’t change this ID later.",
            "8 से 32 अंक चुनें। बाद में आईडी नहीं बदली जा सकती।",
          )}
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
