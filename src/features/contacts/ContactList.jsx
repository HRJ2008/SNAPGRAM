import { useState } from "react";
import { Copy } from "lucide-react";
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
    <form className="stack" onSubmit={submit}>
      <Avatar name={name.trim() || "?"} />
      {db && (
        <>
          <span>{user.email}</span>
          <div>
            {t("Your Snapgram ID", "आपकी Snapgram आईडी")}
            <div className="id-line">
              <code>{user.id}</code>
              <IconButton
                label={t("Copy ID", "आईडी कॉपी करें")}
                icon={Copy}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(user.id);
                    setNotice(t("Copied", "कॉपी किया"));
                  } catch {
                    setNotice(
                      t(
                        "Select the ID and copy it manually.",
                        "आईडी चुनकर कॉपी करें।",
                      ),
                    );
                  }
                }}
              />
            </div>
          </div>
        </>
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
        <p>
          {t(
            "Local demo profile · Saved in this browser only",
            "लोकल डेमो प्रोफ़ाइल · केवल इस ब्राउज़र में सेव होगी",
          )}
        </p>
      )}
      {notice && <span role="status">{notice}</span>}
      <button className="primary" disabled={busy || !name.trim()}>
        {t("Save changes", "बदलाव सेव करें")}
      </button>
    </form>
  );
}
export function NewChat({ create }) {
  const { t } = useApp();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await create(value.trim());
    } catch {
      setError(
        db
          ? t(
              "Could not open chat. Check the other person’s ID and your connection.",
              "चैट नहीं खुली। दूसरे व्यक्ति की आईडी और कनेक्शन जाँचें।",
            )
          : t("Unable to save chat.", "चैट सेव नहीं हुई।"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        {db
          ? t(
              "Ask the other person for the Snapgram ID shown in their profile.",
              "दूसरे व्यक्ति से उनकी प्रोफ़ाइल में दिखने वाली Snapgram आईडी माँगें।",
            )
          : t(
              "Create a conversation on this device. No one else will receive your messages.",
              "इस डिवाइस पर चैट बनाएँ। किसी और को आपके मैसेज नहीं मिलेंगे।",
            )}
      </p>
      <label>
        {db
          ? t("Snapgram ID", "Snapgram आईडी")
          : t("Conversation name", "चैट का नाम")}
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
