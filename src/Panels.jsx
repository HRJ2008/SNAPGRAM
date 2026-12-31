import { useEffect, useRef } from "react";
import {
  X,
  ArrowLeft,
  Contrast,
  Smile,
  Sticker,
  Film,
  Globe,
  Accessibility,
  ChevronRight,
  Play,
  Headphones,
  FileText,
  LogOut,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  Sun,
  Moon,
  Bell,
} from "lucide-react";
import { useApp, IconButton, Avatar } from "./ui";
import { db } from "./lib/supabase";
import { PrivacyPolicy, TermsOfService } from "./Legal";
import Devices from "./features/auth/Devices";
import Notifications from "./features/Notifications";
import { LockForm } from "./features/auth/AppLock";
import Support from "./Support";

function panelTitles(t) {
  return {
    devices: t("Devices and account", "डिवाइस और अकाउंट"),
    language: t("App language", "ऐप की भाषा"),
    access: t("Accessibility", "ऐक्सेसिबिलिटी"),
    animations: t("Animations", "एनिमेशन"),
    support: t("Contact support", "सपोर्ट से संपर्क करें"),
    terms: t("Terms of Service", "सेवा की शर्तें"),
    privacy: t("Privacy Policy", "प्राइवेसी पॉलिसी"),
    settings: t("Settings", "सेटिंग्स"),
    alerts: t("Privacy and alerts", "प्राइवेसी और अलर्ट"),
    appearance: t("Appearance", "दिखावट"),
    profile: t("Profile", "प्रोफ़ाइल"),
    create: t("New chat", "नई चैट"),
    info: t("Contact info", "संपर्क की जानकारी"),
    group: t("New group", "नया ग्रुप"),
    stars: t("Starred messages", "स्टार वाले मैसेज"),
    lock: t("App lock", "ऐप लॉक"),
    report: t("Report", "रिपोर्ट करें"),
    block: t("Block", "ब्लॉक करें"),
    delete: t("Delete chat", "चैट हटाएँ"),
    leaveGroup: t("Leave group", "ग्रुप छोड़ें"),
    reset: t("Reset chats", "चैट रीसेट करें"),
  };
}

export function SettingsMenu({ profile, current }) {
  const { t, settings, leave, close, showSetting } = useApp();
  const titles = panelTitles(t);
  const menu = useRef(null);
  const last = useRef(null);
  useEffect(() => {
    if (current === "settings") {
      (last.current || menu.current.querySelector("h1")).focus();
    } else {
      last.current = menu.current.querySelector('[aria-current="page"]');
    }
  }, [current]);
  function item(name, Icon, value) {
    return (
      <button
        className="setting-item"
        aria-label={titles[name]}
        aria-current={current === name ? "page" : undefined}
        onClick={() => showSetting(name)}
      >
        <Icon />
        <span>{titles[name]}</span>
        {value && <small>{value}</small>}
        <ChevronRight size={18} />
      </button>
    );
  }
  return (
    <nav
      className="settings-menu conversation-pane"
      ref={menu}
      aria-label={titles.settings}
    >
      <header>
        <IconButton
          icon={ArrowLeft}
          label={t("Close settings", "सेटिंग्स बंद करें")}
          onClick={close}
        />
        <h1 tabIndex={-1}>{titles.settings}</h1>
      </header>
      <div className="settings-scroll">
        {profile && (
          <button
            className="profile-link"
            aria-current={current === "profile" ? "page" : undefined}
            onClick={() => showSetting("profile")}
          >
            <Avatar name={profile.display_name} />
            <span>
              <strong>{profile.display_name}</strong>
              <small>{t("View profile", "प्रोफ़ाइल देखें")}</small>
            </span>
            <ChevronRight size={21} />
          </button>
        )}
        <h2>{t("Preferences", "प्राथमिकताएँ")}</h2>
        {item(
          "appearance",
          Sun,
          settings.theme === "light" ? t("Light", "लाइट") : t("Night", "नाइट"),
        )}
        {db && item("alerts", Bell)}
        {item("language", Globe, settings.lang === "hi" ? "हिन्दी" : "English")}
        {item("access", Accessibility)}
        {db && item("devices", MonitorSmartphone)}
        <h2>{t("Help & legal", "सहायता और कानूनी जानकारी")}</h2>
        {item("support", Headphones)}
        {item("privacy", ShieldCheck)}
        {item("terms", FileText)}
        {!db && item("reset", Trash2)}
        <button className="setting-item danger" onClick={() => leave()}>
          <LogOut />
          {db ? t("Sign out", "साइन आउट") : t("Exit", "बाहर जाएँ")}
        </button>
      </div>
    </nav>
  );
}

export default function Panels({ stack, children, reset }) {
  const { t, settings, change, back, open, close } = useApp();
  const ref = useRef(null);
  const page = stack.at(-1);
  const inline = stack[0] === "settings";
  const modal = !!page && !inline;
  useEffect(() => {
    if (!inline) return;
    function escape(event) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open]")
      )
        back();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [inline, back]);
  useEffect(() => {
    if (!modal) return;
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, [modal]);
  useEffect(() => {
    if (ref.current) {
      const body = ref.current.querySelector(".panel-body");
      body.scrollTop = 0;
      if (body.scrollHeight > body.clientHeight) body.focus();
      else ref.current.querySelector("h2").focus();
    }
  }, [page]);
  if (!page || page === "settings") return null;
  const Container = inline ? "section" : "dialog";
  const titles = panelTitles(t);
  function row(name, Icon) {
    return (
      <button className="row" onClick={() => open(name)}>
        <Icon />
        {titles[name]}
        <ChevronRight size={18} />
      </button>
    );
  }
  function toggle(key, label, Icon) {
    return (
      <button
        className="row"
        role="switch"
        aria-checked={settings[key]}
        onClick={() => change({ [key]: !settings[key] })}
      >
        <Icon />
        {label}
        <span className="switch" />
      </button>
    );
  }
  return (
    <Container
      role={inline ? "dialog" : undefined}
      className={inline ? "settings-detail" : "panel-dialog"}
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (!inline && e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <div className="panel-head">
          {stack.length > 1 && (
            <IconButton
              icon={ArrowLeft}
              label={t("Back", "वापस")}
              onClick={back}
            />
          )}
          <h2 id="panel-title" tabIndex={-1}>
            {titles[page]}
          </h2>
          <IconButton label={t("Close", "बंद करें")} icon={X} onClick={close} />
        </div>
        <div className="panel-body" key={page} tabIndex={-1}>
          {page === "appearance" &&
            [
              ["light", Sun, t("Light mode", "लाइट मोड")],
              ["night", Moon, t("Night mode", "नाइट मोड")],
            ].map(([theme, Icon, label]) => (
              <button
                key={theme}
                className="row"
                aria-pressed={settings.theme === theme}
                onClick={() => change({ theme })}
              >
                <Icon />
                {label}
                <span className="radio" />
              </button>
            ))}
          {page === "language" &&
            ["en", "hi"].map((lang) => (
              <button
                key={lang}
                className="row"
                aria-pressed={lang === settings.lang}
                onClick={() => {
                  change({ lang });
                  back();
                }}
              >
                <span className="radio" />
                <span lang={lang}>{lang === "en" ? "English" : "हिन्दी"}</span>
                <small>
                  {lang === "en" ? t("English", "अंग्रेज़ी") : t("Hindi", "हिन्दी")}
                </small>
              </button>
            ))}
          {page === "access" && (
            <>
              {toggle(
                "contrast",
                t("Increase contrast", "कंट्रास्ट बढ़ाएँ"),
                Contrast,
              )}
              <p>
                {t(
                  "Use darker controls and stronger text contrast.",
                  "बटन और टेक्स्ट को गहरे रंग में दिखाएँ।",
                )}
              </p>
              {row("animations", Play)}
            </>
          )}
          {page === "animations" && (
            <>
              <p>
                {t(
                  "Choose which effects play automatically. Your device’s reduced motion preference takes priority.",
                  "अपने आप चलने वाले इफ़ेक्ट चुनें। डिवाइस की कम मोशन सेटिंग को प्राथमिकता मिलेगी।",
                )}
              </p>
              {toggle("emoji", t("Emoji", "इमोजी"), Smile)}
              {toggle("stickers", t("Stickers", "स्टिकर"), Sticker)}
              {toggle("gif", "GIF", Film)}
              <p className="small">
                {t(
                  "Choose whether stickers and GIFs appear in the attachment menu.",
                  "अटैचमेंट मेन्यू में स्टिकर और GIF दिखाएँ।",
                )}
              </p>
            </>
          )}
          {page === "devices" && db && <Devices />}
          {page === "alerts" && <Notifications />}
          {page === "lock" && <LockForm />}
          {page === "support" && <Support />}
          {page === "privacy" && <PrivacyPolicy />}
          {page === "terms" && <TermsOfService />}
          {page === "reset" && (
            <div className="stack">
              <p>
                {t(
                  "Delete this browser’s conversations and profile and restore the samples? This cannot be undone.",
                  "इस ब्राउज़र की चैट और प्रोफ़ाइल मिटाकर उदाहरण वापस लाएँ? यह बदलाव वापस नहीं हो सकता।",
                )}
              </p>
              <button className="primary" onClick={reset}>
                {titles.reset}
              </button>
              <button className="link" onClick={back}>
                {t("Cancel", "रद्द करें")}
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </Container>
  );
}
