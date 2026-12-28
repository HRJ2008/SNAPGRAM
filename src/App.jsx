import { useState, useEffect, lazy, Suspense } from "react";
import {
  Accessibility,
  CircleHelp,
  Globe,
  ChevronDown,
  ArrowRight,
  Monitor,
} from "lucide-react";
import { Context, Brand, read, save } from "./ui";
import { db, partialConfig } from "./lib/supabase";
import { useSession } from "./features/auth/AuthProvider";
import AuthForm from "./features/auth/AuthForm";
import Panels from "./Panels";
const Messenger = lazy(() => import("./Messenger"));
const defaults = {
  lang: "en",
  contrast: false,
  emoji: true,
  stickers: true,
  gif: true,
};

export default function App() {
  const [settings, setSettings] = useState(() => ({
    ...defaults,
    ...read("settings", {}),
  }));
  const [user, setUser] = useSession();
  const [stack, setStack] = useState([]);
  const [auth, setAuth] = useState(false);
  const [splash, setSplash] = useState(true);
  const [error, setError] = useState("");
  const hi = settings.lang === "hi";
  const t = (en, hindi) => (hi ? hindi : en);
  const open = (name) => setStack((s) => [...s, name]);
  const back = () => setStack((s) => s.slice(0, -1));
  const close = () => setStack([]);
  const persist = (key, value) => {
    if (!save(key, value))
      setError(
        t(
          "Browser storage unavailable. Changes may be lost.",
          "ब्राउज़र में बदलाव सेव नहीं हो सके।",
        ),
      );
  };
  const change = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    persist("settings", next);
  };
  const enter = () => {
    if (db) return setAuth(true);
    persist("demoActive", true);
    setUser({ id: "local" });
  };
  async function leave() {
    if (db) {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) {
        setError(error.message);
        return;
      }
    } else persist("demoActive", false);
    setAuth(false);
    setUser(null);
    close();
  }
  useEffect(() => {
    const timer = setTimeout(
      () => setSplash(false),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650,
    );
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.classList.toggle("contrast", settings.contrast);
  }, [settings]);
  useEffect(() => {
    if (!user) close();
  }, [user?.id]);
  const loading = (
    <div className="splash" role="status">
      <img src="/mark.svg" alt="Snapgram" />
    </div>
  );
  if (splash || user === undefined) return loading;
  return (
    <Context.Provider
      value={{ t, open, close, back, user, leave, settings, change }}
    >
      {error && (
        <button className="toast" role="alert" onClick={() => setError("")}>
          {error} ×
        </button>
      )}
      {user ? (
        <Suspense fallback={loading}>
          <Messenger key={user.id} stack={stack} />
        </Suspense>
      ) : (
        <div className="welcome">
          <header className="mast">
            <Brand />
            <nav>
              <button
                onClick={() => open("access")}
                aria-label={t("Accessibility", "ऐक्सेसिबिलिटी")}
              >
                <Accessibility />
                <span>{t("Accessibility", "ऐक्सेसिबिलिटी")}</span>
              </button>
              <button
                onClick={() => open("help")}
                aria-label={t("Help", "मदद")}
              >
                <CircleHelp />
                <span>{t("Help", "मदद")}</span>
              </button>
            </nav>
          </header>
          <main className="hero">
            <section className="intro">
              {auth ? (
                <AuthForm back={() => setAuth(false)} />
              ) : (
                <>
                  <h1>
                    {hi ? (
                      <>
                        <em>Snapgram</em> में आपका स्वागत है
                      </>
                    ) : (
                      <>
                        Welcome to <em>Snapgram</em>
                      </>
                    )}
                  </h1>
                  <p className="consent">
                    {t("Read our ", "हमारी ")}
                    <button onClick={() => open("privacy")}>
                      {t("Privacy Policy", "प्राइवेसी पॉलिसी")}
                    </button>
                    {t(
                      ". Select “Agree and continue” to accept our ",
                      " पढ़ें। हमारी ",
                    )}
                    <button onClick={() => open("terms")}>
                      {t("Terms of Service", "सेवा की शर्तें")}
                    </button>
                    {t(".", " स्वीकार करने के लिए “स्वीकार करें और आगे बढ़ें” चुनें।")}
                  </p>
                  <button
                    className="language"
                    aria-haspopup="dialog"
                    onClick={() => open("language")}
                  >
                    <Globe size={19} />
                    {t("English", "हिन्दी")}
                    <ChevronDown size={17} />
                  </button>
                  <button className="primary start" onClick={enter}>
                    {t("Agree and continue", "स्वीकार करें और आगे बढ़ें")}
                    <ArrowRight size={21} />
                  </button>
                </>
              )}
            </section>
            <img
              src="/world.svg"
              className="world"
              alt=""
              fetchPriority="high"
            />
          </main>
          <footer>
            {!db ? (
              <span className="inline">
                <Monitor size={17} />
                {partialConfig ? t("Incomplete setup · ", "अधूरा सेटअप · ") : ""}
                {t(
                  "Local demo · Messages stay on this device",
                  "लोकल डेमो · मैसेज इस डिवाइस पर ही रहेंगे",
                )}
              </span>
            ) : (
              <span />
            )}
            <span>© 2026 Snapgram</span>
          </footer>
        </div>
      )}
      {!user && <Panels stack={stack} />}
    </Context.Provider>
  );
}
