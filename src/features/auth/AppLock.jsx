import { createContext, useContext, useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { useApp, read, save } from "../../ui";

const LockContext = createContext(null);
const lockKey = (id) => "lock:" + id;
export function forgetLock(id) {
  try {
    localStorage.removeItem("snapgram:" + lockKey(id));
  } catch {}
}

async function verifier(pin, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new Uint8Array(salt),
      iterations: 600000,
    },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export function LockGate({ children, pending }) {
  const { user, t, leave, close } = useApp();
  const key = lockKey(user.id);
  const [record, setRecord] = useState(() => read(key, null));
  const [locked, setLocked] = useState(Boolean(record));
  useEffect(() => {
    if (!record || locked) return;
    let timer, hiddenAt;
    function check() {
      if (!document.querySelector("dialog.call[open]")) setLocked(true);
    }
    function visibility() {
      clearTimeout(timer);
      if (document.hidden) {
        hiddenAt = Date.now();
        timer = setTimeout(check, 60000);
      } else if (hiddenAt && Date.now() - hiddenAt >= 60000) check();
    }
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [record, locked]);
  useEffect(() => {
    if (locked) close();
  }, [locked]);
  useEffect(() => {
    function sync(e) {
      if (e.key !== "snapgram:" + key) return;
      const current = read(key, null);
      setRecord(current);
      setLocked(Boolean(current));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  function configure(next) {
    if (!save(key, next)) throw Error();
    setRecord(next);
    setLocked(Boolean(next));
    close();
  }
  return (
    <LockContext.Provider
      value={{
        record,
        configure,
        lock: () => setLocked(true),
        unlock: () => setLocked(false),
      }}
    >
      {locked
        ? pending || (
            <main className="lock-screen">
              <section className="stack">
                <LockKeyhole size={36} />
                <h1>{t("Snapgram is locked", "Snapgram लॉक है")}</h1>
                <LockForm unlockOnly />
                <button className="link" onClick={leave}>
                  {t("Log out", "लॉग आउट")}
                </button>
              </section>
            </main>
          )
        : children}
    </LockContext.Provider>
  );
}

export function LockForm({ unlockOnly = false }) {
  const { t } = useApp();
  const { record, configure, lock, unlock } = useContext(LockContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const pin = fields.get("pin");
    if (!record && pin !== fields.get("confirm"))
      return setError(t("PINs do not match.", "पिन मेल नहीं खाते।"));
    setBusy(true);
    try {
      const salt =
        record?.salt ?? Array.from(crypto.getRandomValues(new Uint8Array(16)));
      const hash = await verifier(pin, salt);
      if (record && hash !== record.hash)
        setError(t("Incorrect PIN.", "गलत पिन।"));
      else if (unlockOnly) unlock();
      else configure(record ? null : { salt, hash });
    } catch {
      setError(
        t(
          "Could not use app lock on this device.",
          "इस डिवाइस पर ऐप लॉक उपलब्ध नहीं है।",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const field = {
    type: "password",
    inputMode: "numeric",
    pattern: "[0-9]{6}",
    required: true,
    maxLength: 6,
    autoComplete: "off",
  };
  return (
    <form className="stack" onSubmit={submit}>
      {!unlockOnly && (
        <p>
          {t(
            "This browser locks on reload or after one minute in the background. Logging out removes the PIN.",
            "रीलोड करने पर या एक मिनट बैकग्राउंड में रहने पर यह ब्राउज़र लॉक होगा। लॉग आउट से पिन हट जाएगा।",
          )}
        </p>
      )}
      {record && !unlockOnly && (
        <button type="button" className="primary" onClick={lock}>
          {t("Lock now", "अभी लॉक करें")}
        </button>
      )}
      <label>
        {t("6-digit PIN", "6 अंकों का पिन")}
        <input {...field} name="pin" />
      </label>
      {!record && (
        <label>
          {t("Confirm PIN", "पिन दोबारा डालें")}
          <input {...field} name="confirm" />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {unlockOnly
          ? t("Unlock", "अनलॉक करें")
          : record
            ? t("Turn off app lock", "ऐप लॉक बंद करें")
            : t("Set PIN and lock", "पिन लगाकर लॉक करें")}
      </button>
    </form>
  );
}
