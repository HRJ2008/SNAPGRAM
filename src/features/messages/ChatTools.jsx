import { useState, useRef, useEffect } from "react";
import {
  Camera,
  Mic,
  MapPin,
  Contact,
  FileText,
  Sticker,
  Image,
  Film,
  Video,
  Clock,
  Timer,
  X,
} from "lucide-react";
import { useApp, IconButton } from "../../ui";
import { isAndroid } from "../../lib/platform";
import {
  mediaTypes,
  validMedia,
  schedule,
  scheduled,
  cancelScheduled,
  exportChat,
  download,
} from "./chatTools";
import { Capture, Sheet, Preview, StickerArt } from "./Media";
import "./tools.css";

export const timers = [0, 60, 3600, 86400, 604800];
export function timerLabel(value, t) {
  return [
    t("Off", "बंद"),
    t("1 minute", "1 मिनट"),
    t("1 hour", "1 घंटा"),
    t("24 hours", "24 घंटे"),
    t("7 days", "7 दिन"),
  ][timers.indexOf(value)];
}
const stickers = [
  "🥳",
  "💚",
  "🤩",
  "👏",
  "🫶",
  "😂",
  "🐼",
  "🔥",
  "🚀",
  "🌻",
  "🤗",
  "💯",
];

export function ChatTools({
  tool,
  chat,
  contacts,
  more,
  loadMore,
  paging,
  close,
  share,
  preference,
  lifetime,
  setLifetime,
  members,
}) {
  const { t, user, settings } = useApp();
  const [mode, setMode] = useState(tool),
    [file, setFile] = useState(null),
    [once, setOnce] = useState(false);
  const [location, setLocation] = useState(null),
    [items, setItems] = useState(null);
  const [text, setText] = useState(""),
    [date, setDate] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const abort = useRef(new AbortController());
  useEffect(() => () => abort.current.abort(), []);
  const options = [
    ["photo", Image, t("Photo", "फ़ोटो")],
    ["video", Video, t("Video", "वीडियो")],
    ["document", FileText, t("Document", "दस्तावेज़")],
    ["camera", Camera, t("Camera", "कैमरा")],
    ["voice", Mic, t("Voice message", "वॉइस मैसेज")],
    ["location", MapPin, t("Location", "स्थान")],
    ["contact", Contact, t("Contact", "संपर्क")],
    ["gif", Film, "GIF"],
    ["sticker", Sticker, t("Stickers", "स्टिकर")],
    ["timer", Timer, t("Disappearing messages", "गायब होने वाले मैसेज")],
    ["schedule", Clock, t("Schedule message", "मैसेज शेड्यूल करें")],
  ].filter(
    ([k]) =>
      !(
        (k === "gif" && !settings.gif) ||
        (k === "sticker" && !settings.stickers)
      ),
  );
  const title =
    options.find(([k]) => k === mode)?.[2] ||
    {
      wallpaper: t("Chat wallpaper", "चैट वॉलपेपर"),
      export: t("Export chat", "चैट एक्सपोर्ट करें"),
      attach: t("Share", "शेयर करें"),
    }[mode];
  const failed = t(
    "Couldn’t finish. Check your connection or permissions and try again.",
    "पूरा नहीं हुआ। कनेक्शन और अनुमति जाँचें।",
  );
  async function run(action, finish = true) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      if (finish && !abort.current.signal.aborted) close();
    } catch {
      setError(failed);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (mode === "schedule")
      scheduled(chat.chat_id)
        .then(setItems)
        .catch(() => setError(failed));
  }, [mode, chat.chat_id]);
  function pick(file, kind) {
    if (!file) return;
    if (!validMedia(file, kind)) {
      setError(
        t(
          "Choose a supported file up to 25 MB.",
          "25 MB तक की समर्थित फ़ाइल चुनें।",
        ),
      );
      return;
    }
    setError("");
    setMode(kind);
    setFile(file);
    setOnce(false);
  }
  const files = ["photo", "video", "document", "gif"];
  const send = (extra, file) => run(() => share(extra, file));
  const choices = [
    ["default", isAndroid ? t("Sketches", "स्केच") : t("Dots", "बिंदु")],
    ["lagoon", t("Lagoon", "समुद्र")],
    ["dusk", t("Dusk", "सांझ")],
    ["honey", t("Honey", "शहद")],
    ["plain", t("Plain", "सादा")],
  ];
  return (
    <Sheet
      title={title}
      close={() => {
        if (!busy || mode === "export") close();
      }}
    >
      {mode === "attach" && (
        <div className="share-grid">
          {options.map(([k, Icon, label]) => (
            <button key={k} onClick={() => setMode(k)}>
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      )}
      {files.includes(mode) && !file && (
        <>
          <p>
            {t("Up to 25 MB", "25 MB तक")} ·{" "}
            {
              {
                photo: "JPEG, PNG, WebP",
                video: "MP4, WebM, MOV",
                document: "PDF, TXT, CSV, DOC, DOCX, XLSX, PPTX",
                gif: "GIF",
              }[mode]
            }
          </p>
          <input
            aria-label={title}
            type="file"
            accept={mediaTypes[mode].join(",")}
            onChange={(e) => {
              pick(e.target.files[0], mode);
              e.target.value = "";
            }}
          />
        </>
      )}
      {["camera", "voice"].includes(mode) && !file && (
        <Capture kind={mode} ready={pick} />
      )}
      {file && (
        <>
          <Preview file={file} kind={mode} />
          <small>
            {file.name} · {Math.ceil(file.size / 1024)} KB
          </small>
          {["photo", "video", "voice"].includes(mode) && (
            <>
              <label className="once">
                <input
                  type="checkbox"
                  checked={once}
                  onChange={(e) => setOnce(e.target.checked)}
                />
                {t("View once", "एक बार देखें")}
              </label>
              {once && (
                <small>
                  {t(
                    "Each recipient can open this once. Screenshots and recordings are still possible.",
                    "हर सदस्य एक बार खोल सकता है। स्क्रीनशॉट और रिकॉर्डिंग संभव हैं।",
                  )}
                </small>
              )}
            </>
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={() => send({ kind: mode, name: file.name, once }, file)}
          >
            {busy ? t("Sending…", "भेज रहे हैं…") : t("Send file", "फ़ाइल भेजें")}
          </button>
        </>
      )}
      {mode === "sticker" && (
        <div className="share-grid stickers">
          {stickers.map((value) => (
            <button
              key={value}
              disabled={busy}
              aria-label={value}
              onClick={() => send({ kind: "sticker", value })}
            >
              <StickerArt value={value} />
            </button>
          ))}
        </div>
      )}
      {mode === "location" &&
        (location ? (
          <>
            <p>
              {location.lat}, {location.lng} · ±{location.precision} m
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => send(location)}
            >
              {t("Send this location", "यह स्थान भेजें")}
            </button>
          </>
        ) : (
          <>
            <p>
              {t(
                "Share a single position. You can review it before sending.",
                "एक बार का स्थान भेजें। भेजने से पहले देख सकते हैं।",
              )}
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { coords } = await new Promise((ok, fail) =>
                    navigator.geolocation.getCurrentPosition(ok, fail, {
                      timeout: 15000,
                      enableHighAccuracy: true,
                    }),
                  );
                  setLocation({
                    kind: "location",
                    lat: +coords.latitude.toFixed(6),
                    lng: +coords.longitude.toFixed(6),
                    precision: Math.round(coords.accuracy),
                  });
                }, false)
              }
            >
              {t("Get current location", "वर्तमान स्थान पाएँ")}
            </button>
          </>
        ))}
      {mode === "contact" && (
        <>
          <p>
            {t(
              "Tap to share a Snapgram name and username.",
              "नाम और यूज़रनेम शेयर करने के लिए चुनें।",
            )}
          </p>
          {contacts
            .filter((c) => !c.group_name && !c.blocked)
            .map((c) => (
              <button
                key={c.chat_id}
                className="row"
                disabled={busy}
                onClick={() => send({ kind: "contact", contact: c.chat_id })}
              >
                {c.peer.display_name} · @{c.peer.snapgram_id}
              </button>
            ))}
          {more && (
            <button disabled={paging} onClick={loadMore}>
              {t("Load more chats", "और चैट लोड करें")}
            </button>
          )}
        </>
      )}
      {mode === "timer" && (
        <>
          <p>
            {t(
              "New messages you send here disappear after this long. Resets when you close the chat. Does not apply to scheduled messages or forwards.",
              "इस चैट में आपके नए मैसेज इतने समय बाद गायब होंगे। चैट बंद करने पर सेटिंग रीसेट होगी। शेड्यूल और फ़ॉरवर्ड पर लागू नहीं है।",
            )}
          </p>
          {timers.map((n) => (
            <button
              className="row"
              aria-pressed={lifetime === n}
              key={n}
              onClick={() => {
                setLifetime(n);
                close();
              }}
            >
              {timerLabel(n, t)}
            </button>
          ))}
        </>
      )}
      {mode === "wallpaper" && (
        <div className="wall-grid">
          {choices.map(([v, label]) => (
            <button
              key={v}
              data-wall={v}
              disabled={busy}
              aria-pressed={(chat.wallpaper || "default") === v}
              onClick={() => run(() => preference("wallpaper", v))}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      {mode === "schedule" && (
        <>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const time = new Date(date);
              if (
                !date ||
                !(time > Date.now()) ||
                time - Date.now() > 365 * 86400000
              ) {
                setError(
                  t(
                    "Choose a future time within 365 days.",
                    "अगले 365 दिनों में कोई समय चुनें।",
                  ),
                );
                return;
              }
              run(async () => {
                await schedule(chat.chat_id, text.trim(), time.toISOString());
                setText("");
                setDate("");
                setItems(await scheduled(chat.chat_id));
              }, false);
            }}
          >
            <textarea
              maxLength={4000}
              aria-label={t("Scheduled text", "शेड्यूल मैसेज")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
            />
            <label>
              {t("Send at (local time)", "स्थानीय समय")}
              <input
                type="datetime-local"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <small>
              {t(
                "Delivered within about a minute of the selected time, even when offline.",
                "ऐप बंद होने पर भी चुने हुए समय के लगभग एक मिनट में भेजा जाएगा।",
              )}
            </small>
            <button
              className="primary"
              disabled={busy || !text.trim() || !date}
            >
              {t("Schedule", "शेड्यूल करें")}
            </button>
          </form>
          {items?.map((m) => (
            <div className="inline" key={m.id}>
              <div className="cell">
                <strong>{m.body}</strong>
                <small>
                  {m.failed
                    ? t("Failed", "विफल")
                    : new Date(m.due_at).toLocaleString(settings.lang)}
                </small>
              </div>
              <IconButton
                icon={X}
                label={t("Cancel scheduled message", "शेड्यूल हटाएँ")}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await cancelScheduled(m.id);
                    setItems((old) => old.filter((item) => item.id !== m.id));
                  }, false)
                }
              />
            </div>
          ))}
        </>
      )}
      {mode === "export" && (
        <>
          <p>
            {t(
              "Download a private text transcript of your entire available history, including file labels. Excludes files, deleted, disappearing and view-once messages.",
              "उपलब्ध चैट और फ़ाइल नाम टेक्स्ट में डाउनलोड करें। फ़ाइलें, हटाए गए, एक बार और गायब होने वाले मैसेज शामिल नहीं हैं।",
            )}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const blob = await exportChat(
                  chat,
                  user.id,
                  members,
                  abort.current.signal,
                );
                if (!abort.current.signal.aborted)
                  download(blob, "Snapgram-" + chat.chat_id + ".txt");
              })
            }
          >
            {busy
              ? t("Preparing…", "तैयार हो रहा है…")
              : t("Download transcript", "चैट डाउनलोड करें")}
          </button>
        </>
      )}
      {!!lifetime &&
        mode !== "timer" &&
        tool === "attach" &&
        mode !== "schedule" && (
          <small>
            {t("Disappears after ", "गायब होगा ")}
            {timerLabel(lifetime, t)}
          </small>
        )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  );
}
