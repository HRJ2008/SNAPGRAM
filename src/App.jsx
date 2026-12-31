import { useState, useEffect, lazy, Suspense } from "react";
import {
  Accessibility,
  Headphones,
  Download,
  Globe,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { Context, Brand, IconButton, read, save } from "./ui";
import { db, partialConfig } from "./lib/supabase";
import { useSession } from "./features/auth/AuthProvider";
import AuthForm from "./features/auth/AuthForm";
import { initializeNativeAuth } from "./features/auth/nativeAuth";
import { isAndroid } from "./lib/platform";
import { listenForBack, useAndroidBack } from "./lib/androidBack";
import { LockGate, forgetLock } from "./features/auth/AppLock";
import ProfileSetup from "./features/contacts/ProfileSetup";
import { clearOutbox } from "./features/messages/useOutbox";
import { availability } from "./features/messages/useSignals";
import { disablePush } from "./features/Notifications";
import Panels from "./Panels";
const loadMessenger = () => import("./Messenger");
const Messenger = lazy(loadMessenger);
function Workspace({ stack, pending, loading }) {
  useEffect(() => {
    loadMessenger().catch(() => {});
  }, []);
  const renderInbox = (profile, initial) => (
    <Suspense fallback={loading}>
      <Messenger stack={stack} initialProfile={profile} initial={initial} />
    </Suspense>
  );
  if (!db) return pending || renderInbox();
  return (
    <ProfileSetup pending={pending} loading={loading}>
      {renderInbox}
    </ProfileSetup>
  );
}
const defaults = {
  lang: "en",
  theme: "night",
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
  const showSetting = (name) =>
    setStack(name ? ["settings", name] : ["settings"]);
  const open = (name) =>
    setStack((s) => (s.at(-1) === "settings" ? [name] : [...s, name]));
  const back = () => setStack((s) => s.slice(0, -1));
  const close = () => setStack([]);
  useEffect(listenForBack, []);
  useAndroidBack(stack.length > 0, back, 5);
  useAndroidBack(!user && auth, () => setAuth(false));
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
  const enter = async (event) => {
    const panel = event.currentTarget.closest(".intro");
    if (
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
      panel.animate
    ) {
      if (panel.getAnimations().length) return;
      await panel.animate(
        [{ opacity: 1 }, { opacity: 0, transform: "translateX(-12px)" }],
        { duration: 250, easing: "ease-in" },
      ).finished;
    }
    setAuth(true);
  };
  async function leave(scope) {
    if (db) {
      await Promise.allSettled([availability(false), disablePush(user.id)]);
      const { error } = await db.auth.signOut({
        scope: scope === "global" ? "global" : "local",
      });
      if (error) {
        setError(error.message);
        return;
      }
    }
    await clearOutbox(user?.id);
    forgetLock(user?.id);
    setAuth(false);
    setUser(null);
    close();
  }
  useEffect(() => {
    const timer = setTimeout(
      () => setSplash(false),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : Math.max(0, 1000 - performance.now()),
    );
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.classList.toggle("contrast", settings.contrast);
  }, [settings]);
  useEffect(() => {
    const showNativeAuthError = (event) => setError(event.detail);
    window.addEventListener("snapgram:native-auth-error", showNativeAuthError);
    return () =>
      window.removeEventListener(
        "snapgram:native-auth-error",
        showNativeAuthError,
      );
  }, []);
  useEffect(() => {
    initializeNativeAuth().catch((error) => {
      console.error("Snapgram native sign-in could not be initialized:", error);
    });
  }, []);
  useEffect(() => {
    if (!user) close();
  }, [user?.id]);
  const loading = (
    <div className="splash">
      <img src="/snapgram.png" alt="Snapgram" />
    </div>
  );
  if (user === undefined || (!user && splash)) return loading;
  return (
    <Context.Provider
      value={{
        t,
        open,
        close,
        back,
        showSetting,
        user,
        leave,
        settings,
        change,
      }}
    >
      {error && (
        <button className="toast" role="alert" onClick={() => setError("")}>
          {error} ×
        </button>
      )}
      {user ? (
        <LockGate key={user.id} pending={splash && loading}>
          <Workspace
            stack={stack}
            pending={splash && loading}
            loading={loading}
          />
        </LockGate>
      ) : (
        <div className="welcome">
          <header className="mast">
            <div className="inline">
              {auth && (
                <IconButton
                  icon={ArrowLeft}
                  label={t("Back", "वापस")}
                  onClick={() => setAuth(false)}
                />
              )}
              <Brand />
            </div>
            <nav>
              <button
                onClick={() => open("access")}
                aria-label={t("Accessibility", "ऐक्सेसिबिलिटी")}
              >
                <Accessibility />
                <span>{t("Accessibility", "ऐक्सेसिबिलिटी")}</span>
              </button>
              {!isAndroid && (
                <a href="/downloads" aria-label={t("Downloads", "डाउनलोड")}>
                  <Download aria-hidden="true" />
                  <span>{t("Downloads", "डाउनलोड")}</span>
                </a>
              )}
              <button
                onClick={() => open("support")}
                aria-label={t("Contact support", "सपोर्ट से संपर्क करें")}
                aria-haspopup="dialog"
              >
                <Headphones />
                <span>{t("Contact support", "सपोर्ट से संपर्क करें")}</span>
              </button>
            </nav>
          </header>
          <main className="hero">
            {auth ? (
              <AuthForm />
            ) : (
              <section className="intro">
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
                    ". By continuing, you accept our ",
                    " पढ़ें। आगे बढ़कर आप हमारी ",
                  )}
                  <button onClick={() => open("terms")}>
                    {t("Terms of Service", "सेवा की शर्तें")}
                  </button>
                  {t(".", " स्वीकार करते हैं।")}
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
              </section>
            )}
            <img
              src="/globe.png"
              width="1331"
              height="1181"
              className="world"
              alt=""
              fetchPriority="high"
            />
          </main>
          <footer>
            {partialConfig && <span>{t("Incomplete setup", "अधूरा सेटअप")}</span>}
            <span>© 2026 Snapgram</span>
          </footer>
        </div>
      )}
      {!user && <Panels stack={stack} />}
    </Context.Provider>
  );
}
