import { useState, useEffect } from "react";
import { LockKeyhole } from "lucide-react";
import { useApp } from "../../ui";
import { Sheet } from "./Media";
import { deviceDB } from "./deviceStore";
import {
  registerDevice,
  participants,
  trustKey,
  localDevice,
  seal,
  unseal,
} from "./sealed";

export function useEncryptedText(user, chat) {
  const [trusted, setTrusted] = useState(undefined);
  const [error, setError] = useState(false);
  const key = trustKey(user, chat);
  useEffect(() => {
    let active = true;
    deviceDB()
      .then((store) => store.get("trusted", key))
      .then((rows) => {
        if (active) {
          setTrusted(rows ?? null);
          if (rows) registerDevice(user).catch(() => {});
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    const change = window.BroadcastChannel
      ? new BroadcastChannel("keys:" + key)
      : null;
    if (change)
      change.onmessage = async () => {
        try {
          const value = await (await deviceDB()).get("trusted", key);
          if (active) setTrusted(value ?? null);
        } catch {
          if (active) setError(true);
        }
      };
    return () => {
      active = false;
      change?.close();
    };
  }, [key]);
  async function trust(rows) {
    const store = await deviceDB();
    if (rows) await store.put("trusted", rows, key);
    else await store.delete("trusted", key);
    setTrusted(rows);
    setError(false);
    if (window.BroadcastChannel) {
      const change = new BroadcastChannel("keys:" + key);
      change.postMessage("changed");
      change.close();
    }
  }
  async function encrypt(text) {
    if (!trusted) throw Error("Check encryption settings");
    return seal(await localDevice(user), trusted, chat, user, text);
  }
  return { trusted, trust, encrypt, error };
}

export function EncryptionSettings({ chat, state, close }) {
  const { user, t } = useApp();
  const [rows, setRows] = useState([]),
    [error, setError] = useState(false),
    [agreed, agree] = useState(false);
  useEffect(() => {
    participants(user.id, chat)
      .then(setRows)
      .catch(() => setError(true));
  }, [user.id, chat]);
  const available = rows.length > 1 && rows.every((m) => m.pub);
  return (
    <Sheet
      title={t("End-to-end encrypted text", "एंड-टू-एंड एन्क्रिप्टेड टेक्स्ट")}
      close={close}
    >
      <p>
        {t(
          "Verify every device key with its owner before enabling. Only new text you send in this chat from this browser is encrypted. Files, history and scheduled messages are excluded. Clearing browser data loses your keys.",
          "हर कुंजी की पुष्टि करें। इस ब्राउज़र से इस चैट में भेजे गए नए टेक्स्ट ही एन्क्रिप्ट होंगे। फ़ाइलें, इतिहास और शेड्यूल बाहर हैं। ब्राउज़र डेटा मिटाने से कुंजी मिटेगी।",
        )}
      </p>
      {rows.map((m) => (
        <div className="device-key" key={m.member + m.pub}>
          <strong>{m.label}</strong>
          <code>
            {m.pub ||
              t(
                "Register a device in Settings → Devices",
                "सेटिंग → डिवाइस में जोड़ें",
              )}
          </code>
        </div>
      ))}
      {available && (
        <label className="once">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => agree(e.target.checked)}
          />
          {t("I verified these keys", "मैंने कुंजियों की पुष्टि की है")}
        </label>
      )}
      <button
        className="primary"
        disabled={!available || !agreed}
        onClick={() =>
          state
            .trust(rows)
            .then(close)
            .catch(() => setError(true))
        }
      >
        {t("Enable encrypted text", "एन्क्रिप्शन चालू करें")}
      </button>
      {state.trusted && (
        <button
          className="row danger"
          onClick={() =>
            state
              .trust(null)
              .then(close)
              .catch(() => setError(true))
          }
        >
          {t("Switch to standard chat", "सामान्य चैट चालू करें")}
        </button>
      )}
      {error && (
        <p role="alert">
          {t("Could not verify devices.", "डिवाइस की जाँच नहीं हुई।")}
        </p>
      )}
    </Sheet>
  );
}
export function EncryptedText({ message }) {
  const { user, t } = useApp();
  const [text, setText] = useState(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const device = await localDevice(user.id);
      const trusted = await (
        await deviceDB()
      ).get("trusted", trustKey(user.id, message.chat_id));
      const body = unseal(device, message);
      if (active)
        setText({
          body,
          verified: trusted?.some(
            (m) =>
              m.member === message.sender_id && m.pub === message.envelope.from,
          ),
        });
    })().catch(() => {
      if (active) setText(false);
    });
    return () => {
      active = false;
    };
  }, [message, user.id]);
  return (
    <>
      <LockKeyhole size={13} />{" "}
      {text?.body ??
        (text === false
          ? t("Unavailable on this device", "इस डिवाइस पर उपलब्ध नहीं")
          : t("Encrypted text", "एन्क्रिप्टेड टेक्स्ट"))}
      {text && !text.verified && (
        <small className="device-key">
          {t("Unverified sender key", "असत्यापित कुंजी")}{" "}
          <code>{message.envelope.from}</code>
        </small>
      )}
    </>
  );
}
