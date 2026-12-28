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
  CircleHelp,
  LogOut,
  UserRound,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useApp, IconButton } from "./ui";
import { db } from "./lib/supabase";
import Help from "./Help";
import Support from "./Support";

export default function Panels({ stack, children, reset }) {
  const { t, settings, change, back, open, close, leave } = useApp();
  const ref = useRef(null);
  const page = stack.at(-1);
  useEffect(() => {
    if (!page) return;
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, [Boolean(page)]);
  useEffect(() => {
    if (page) {
      ref.current.querySelector("h2").focus();
      ref.current.scrollTop = 0;
    }
  }, [page]);
  if (!page) return null;
  const titles = {
    language: t("App language", "ऐप की भाषा"),
    access: t("Accessibility", "ऐक्सेसिबिलिटी"),
    animations: t("Animations", "एनिमेशन"),
    help: t("Help center", "मदद केंद्र"),
    support: t("Contact support", "सपोर्ट से संपर्क करें"),
    terms: t("Terms of Service", "सेवा की शर्तें"),
    privacy: t("Privacy Policy", "प्राइवेसी पॉलिसी"),
    settings: t("Settings", "सेटिंग्स"),
    profile: t("Profile", "प्रोफ़ाइल"),
    create: t("New chat", "नई चैट"),
    info: t("Chat details", "चैट की जानकारी"),
    reset: t("Reset local demo", "लोकल डेमो रीसेट करें"),
  };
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
    <dialog
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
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
                "Sticker and GIF preferences are saved for later. These formats are not available yet.",
                "स्टिकर और GIF के विकल्प सेव होंगे। ये अभी उपलब्ध नहीं हैं।",
              )}
            </p>
          </>
        )}
        {page === "help" && <Help />}
        {page === "support" && <Support />}
        {page === "privacy" && (
          <div className="stack">
            <p>
              {t(
                "Language and accessibility preferences are stored in this browser. Anyone who uses this browser profile can see its local demo chats. Reset the demo from Settings to clear them.",
                "भाषा और ऐक्सेसिबिलिटी इस ब्राउज़र में सेव होती हैं। इस ब्राउज़र प्रोफ़ाइल को इस्तेमाल करने वाले डेमो चैट देख सकते हैं। सेटिंग्स से डेमो रीसेट करें।",
              )}
            </p>
            <p>
              {t(
                "In connected mode, Supabase processes your email, login, profile and messages. Chat partners can see your name, profile, ID and shared messages. The service operator can access stored content. Messages are not end-to-end encrypted.",
                "कनेक्टेड मोड में Supabase आपके ईमेल, लॉगिन, प्रोफ़ाइल और मैसेज का उपयोग करता है। चैट के सदस्य नाम, प्रोफ़ाइल, आईडी और साझा मैसेज देख सकते हैं। सेवा संचालक सेव की गई सामग्री देख सकते हैं। मैसेज एंड-टू-एंड एन्क्रिप्टेड नहीं हैं।",
              )}
            </p>
          </div>
        )}
        {page === "terms" && (
          <p>
            {t(
              "Use Snapgram lawfully. Respect others’ privacy and only share content you have permission to send. Do not use the service for spam, harassment or impersonation. This preview may change or lose data. Keep a separate copy of anything important.",
              "Snapgram का उपयोग कानून के अनुसार करें। दूसरों की प्राइवेसी का सम्मान करें। केवल अनुमति वाली सामग्री साझा करें। स्पैम, उत्पीड़न और किसी और के नाम का इस्तेमाल न करें। इस प्रीव्यू का डेटा बदल या मिट सकता है। ज़रूरी डेटा की अलग कॉपी रखें।",
            )}
          </p>
        )}
        {page === "settings" && (
          <>
            {row("profile", UserRound)}
            {row("language", Globe)}
            {row("access", Accessibility)}
            {row("help", CircleHelp)}
            {row("privacy", ShieldCheck)}
            {!db && row("reset", Trash2)}
            <button className="row danger" onClick={leave}>
              <LogOut />
              {db
                ? t("Sign out", "साइन आउट")
                : t("Exit demo", "डेमो से बाहर जाएँ")}
            </button>
          </>
        )}
        {page === "reset" && (
          <div className="stack">
            <p>
              {t(
                "Delete this browser’s demo conversations and profile and restore the samples? This cannot be undone.",
                "इस ब्राउज़र की डेमो चैट और प्रोफ़ाइल मिटाकर उदाहरण वापस लाएँ? यह बदलाव वापस नहीं हो सकता।",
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
    </dialog>
  );
}
