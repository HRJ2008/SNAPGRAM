import { useEffect, useState } from "react";
import { useApp } from "../../ui";
import { db, query } from "../../lib/supabase";
import { registerDevice } from "../messages/sealed";
import { deviceDB } from "../messages/deviceStore";
import { clearOutbox } from "../messages/useOutbox";
import { forgetLock } from "./AppLock";
import { disablePush } from "../Notifications";

export default function Devices() {
  const { user, t, leave } = useApp();
  const [sessions, setSessions] = useState([]),
    [reports, setReports] = useState(null);
  const [key, setKey] = useState(""),
    [confirm, setConfirm] = useState(""),
    [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  async function refresh() {
    const data = await query(db.rpc("my_sessions"));
    setSessions(data);
    if (await query(db.rpc("is_operator")))
      setReports(await query(db.rpc("moderation_queue")));
  }
  async function run(fn) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch {
      setNotice(
        t(
          "Could not complete. Check your connection and sign in again.",
          "पूरा नहीं हुआ। कनेक्शन जाँचकर फिर लॉग इन करें।",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run(refresh);
  }, []);
  async function logout(others) {
    await query(db.rpc("remove_push_sessions", { keep_current: others }));
    if (others) {
      await query(db.auth.signOut({ scope: "others" }));
      await refresh();
      setNotice(t("Other sessions signed out.", "अन्य डिवाइस साइन आउट हो गए।"));
    } else await leave("global");
  }
  async function remove() {
    if (confirm !== "DELETE") return;
    const { error } = await db.functions.invoke("snapgram-account", {
      body: { confirm },
    });
    if (error) {
      if (error.context?.status === 403) {
        setNotice(
          t(
            "Sign out, sign in again and confirm within 5 minutes.",
            "फिर लॉग इन करके 5 मिनट में पुष्टि करें।",
          ),
        );
        return;
      }
      throw error;
    }
    await disablePush(user.id).catch(() => {});
    await clearOutbox(user.id);
    try {
      localStorage.removeItem("snapgram:shortcuts:" + user.id);
      localStorage.removeItem("snapgram:inbox:" + user.id);
    } catch {}
    forgetLock(user.id);
    await deviceDB()
      .then(async (store) => {
        await store.delete("keys", user.id);
        const range = IDBKeyRange.bound(user.id + ":", user.id + ":\uffff");
        await store.delete("trusted", range);
      })
      .catch(() => {});
    await db.auth.signOut({ scope: "local" });
    window.location.reload();
  }
  const current = sessions.find((s) => s.current_device);
  return (
    <div className="stack device-panel">
      {notice && <p role="alert">{notice}</p>}
      {sessions.map((s, i) => (
        <div key={s.started + i} className="device-key">
          <strong>
            {s.current_device
              ? t("This session", "यह सत्र")
              : t("Other session", "दूसरा सत्र")}
          </strong>
          <small>{new Date(s.last_active).toLocaleString()}</small>
          <small>{s.device}</small>
        </div>
      ))}
      <button
        className="row"
        disabled={busy}
        onClick={() =>
          run(async () => setKey((await registerDevice(user.id)).pub))
        }
      >
        {t(
          "Register encrypted text on this device",
          "इस डिवाइस पर एन्क्रिप्टेड टेक्स्ट जोड़ें",
        )}
      </button>
      {key && (
        <div className="device-key">
          <strong>
            {t("Your public device key", "इस डिवाइस की सार्वजनिक कुंजी")}
          </strong>
          <code>{key}</code>
        </div>
      )}
      {sessions.length > 1 && (
        <button
          className="row"
          disabled={busy}
          onClick={() => run(() => logout(true))}
        >
          {t("Sign out other devices", "बाकी डिवाइस से साइन आउट करें")}
        </button>
      )}
      <button
        className="row"
        disabled={busy}
        onClick={() => run(() => logout(false))}
      >
        {t("Sign out all devices", "सभी डिवाइस से साइन आउट करें")}
      </button>
      {reports && (
        <>
          <h3>
            {t("Moderation", "रिपोर्ट समीक्षा")} · {reports.length}
          </h3>
          {reports.map((r) => (
            <div className="device-key" key={r.chat_id + r.reporter}>
              <strong>{r.subject}</strong>
              <small>{new Date(r.reported_at).toLocaleString()}</small>
              <p>{r.reason}</p>
              {r.direct && (
                <button
                  className="row danger"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        t(
                          "Restrict this contact’s messages and calls for 24 hours?",
                          "इस संपर्क पर 24 घंटे की रोक लगाएँ?",
                        ),
                      )
                    )
                      run(async () => {
                        await query(
                          db.rpc("restrict_reported", {
                            author: r.reporter,
                            target: r.chat_id,
                            stamp: r.reported_at,
                          }),
                        );
                        await refresh();
                      });
                  }}
                >
                  {t("Restrict for 24 hours", "24 घंटे रोकें")}
                </button>
              )}
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await query(
                      db.rpc("resolve_report", {
                        author: r.reporter,
                        target: r.chat_id,
                        stamp: r.reported_at,
                      }),
                    );
                    await refresh();
                  })
                }
              >
                {t("Mark reviewed", "समीक्षा पूरी")}
              </button>
            </div>
          ))}
        </>
      )}
      <button
        className="row danger"
        disabled={busy}
        onClick={() => setDeleting(!deleting)}
      >
        {t("Delete account", "अकाउंट हटाएँ")}
      </button>
      {deleting && (
        <>
          <p>
            {t(
              "Permanently removes your account, uploads, group messages and direct chats for both participants. Sign in again if this session is older than five minutes. Type DELETE to confirm.",
              "अकाउंट, अपलोड, आपके ग्रुप मैसेज और दोनों पक्षों की सीधी चैट हमेशा के लिए हटेंगी। पाँच मिनट से पुराना सत्र हो तो फिर लॉग इन करें। पुष्टि के लिए DELETE लिखें।",
            )}
          </p>
          <input
            aria-label="DELETE"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
          <button
            className="row danger"
            disabled={!current || busy || confirm !== "DELETE"}
            onClick={() => run(remove)}
          >
            {t("Permanently delete", "हमेशा के लिए हटाएँ")}
          </button>
        </>
      )}
    </div>
  );
}
