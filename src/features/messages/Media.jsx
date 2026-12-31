import { useState, useEffect, useRef, useId } from "react";
import {
  X,
  Eye,
  Download,
  Play,
  FileText,
  MapPin,
  Copy,
  Mic,
  Square,
  Camera,
} from "lucide-react";
import { IconButton, useApp } from "../../ui";
import { isAndroid } from "../../lib/platform";
import {
  openMedia,
  download,
  documentName,
  maxBytes,
  validMedia,
} from "./chatTools";

export function Sheet({ title, close, children }) {
  const ref = useRef(null),
    id = useId();
  const { t } = useApp();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="panel-dialog chat-sheet"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <div className="panel-head">
          <h2 id={id}>{title}</h2>
          <IconButton label={t("Close", "बंद करें")} icon={X} onClick={close} />
        </div>
        <div className="panel-body stack">{children}</div>
      </div>
    </dialog>
  );
}
export function Preview({ file, kind }) {
  const [url, setURL] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setURL(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  if (!url) return null;
  if (kind === "document")
    return (
      <strong>
        <FileText size={18} /> {file.name}
      </strong>
    );
  if (kind === "voice")
    return isAndroid ? (
      <VoicePlayer url={url} />
    ) : (
      <audio controls src={url} controlsList="nodownload" />
    );
  if (kind === "video")
    return <video playsInline controls controlsList="nodownload" src={url} />;
  return <img src={url} alt={kind === "gif" ? "GIF" : "Photo"} />;
}

function VoicePlayer({ url }) {
  const { t } = useApp();
  const audio = useRef(null);
  const [rate, setRate] = useState(1);
  return (
    <>
      <audio ref={audio} controls src={url} controlsList="nodownload" />
      <div
        className="voice-rates"
        role="group"
        aria-label={t("Playback speed", "चलाने की गति")}
      >
        {[1, 1.5, 2].map((speed) => (
          <button
            key={speed}
            type="button"
            aria-pressed={rate === speed}
            onClick={() => {
              audio.current.playbackRate = speed;
              setRate(speed);
            }}
          >
            {speed}×
          </button>
        ))}
      </div>
    </>
  );
}

const badges = {
  "🥳": ["Party!", "जश्न!", "#ffbf5b"],
  "💚": ["Love", "प्यार", "#69e6b7"],
  "🤩": ["Wow!", "वाह!", "#ffabcf"],
  "👏": ["Bravo!", "शाबाश!", "#b2b3ff"],
  "🫶": ["Thanks", "शुक्रिया", "#ffcd87"],
  "😂": ["LOL", "हाहा", "#79ceff"],
  "🐼": ["Hi!", "हाय!", "#aadf99"],
  "🔥": ["Fire", "आग", "#ff967d"],
  "🚀": ["Go!", "चलो!", "#99cdff"],
  "🌻": ["Morning", "सुप्रभात", "#ffdb60"],
  "🤗": ["Hugs", "झप्पी", "#f1b2ff"],
  "💯": ["Perfect", "बढ़िया", "#75e0cd"],
};
export function StickerArt({ value }) {
  const { t } = useApp();
  const [en, hi, background] = badges[value] ?? ["", "", "#eee"];
  return (
    <span className="sticker-art" style={{ background }}>
      <span>{value}</span>
      <b>{t(en, hi)}</b>
    </span>
  );
}
export function SharedMedia({ message, mine }) {
  const { t } = useApp(),
    a = message.attachment;
  const [blob, setBlob] = useState(null),
    [status, setStatus] = useState("");
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  useEffect(() => {
    if (!a.once || !blob) return;
    function hide() {
      if (document.hidden) setBlob(null);
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [blob, a.once]);
  if (a.kind === "sticker") return <StickerArt value={a.value} />;
  if (a.kind === "location")
    return (
      <a
        className="media-link"
        href={
          "https://www.openstreetmap.org/?mlat=" +
          a.lat +
          "&mlon=" +
          a.lng +
          "#map=16/" +
          a.lat +
          "/" +
          a.lng
        }
        rel="noreferrer"
        target="_blank"
      >
        <MapPin size={18} />
        {message.body}
      </a>
    );
  if (a.kind === "contact")
    return (
      <>
        <button
          type="button"
          className="media-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText("@" + a.username);
              setStatus(t("Username copied", "यूज़रनेम कॉपी हुआ"));
            } catch {
              setStatus("@" + a.username);
            }
          }}
        >
          <Copy size={16} />
          {message.body}
        </button>
        <small role="status">{status}</small>
      </>
    );
  if (a.once && mine) return <span>{message.body}</span>;
  const doc = a.kind === "document",
    busy = status === "loading",
    used = status === "opened";
  async function show() {
    if (busy || used) return;
    setStatus("loading");
    try {
      const data = await openMedia(message);
      if (!alive.current) return;
      if (doc) download(data, documentName(a));
      else if (!a.once || !document.hidden) setBlob(data);
      setStatus(a.once ? "opened" : "");
    } catch {
      if (alive.current) setStatus("error");
    }
  }
  const Icon = a.once ? Eye : doc ? Download : Play;
  return (
    <>
      <button
        type="button"
        className="media-link"
        disabled={busy || used}
        onClick={show}
      >
        <Icon size={18} />
        {used
          ? t("Opened", "देख लिया")
          : busy
            ? t("Opening…", "खुल रहा है…")
            : message.body}
      </button>
      {!a.once && (
        <small>
          {a.name} · {Math.ceil(a.size / 1024)} KB
        </small>
      )}
      {status === "error" && (
        <small role="alert">
          {t(
            "Unavailable, already opened or offline.",
            "उपलब्ध नहीं है, पहले देखा गया या ऑफ़लाइन है।",
          )}
        </small>
      )}
      {blob && (
        <Sheet title={message.body} close={() => setBlob(null)}>
          <Preview file={blob} kind={a.kind} />
          {a.once && (
            <p>
              {t(
                "Closing this view ends access.",
                "बंद करने पर इसे दोबारा नहीं खोल सकेंगे।",
              )}
            </p>
          )}
        </Sheet>
      )}
    </>
  );
}

export function Capture({ kind, ready }) {
  const { t } = useApp(),
    camera = kind === "camera",
    video = useRef(null),
    stream = useRef(null),
    rec = useRef(null),
    alive = useRef(true);
  const [state, setState] = useState("idle"),
    [seconds, tick] = useState(0);
  const stopTracks = () =>
    stream.current?.getTracks().forEach((track) => track.stop());
  useEffect(
    () => () => {
      alive.current = false;
      if (rec.current?.state === "recording") rec.current.stop();
      stopTracks();
    },
    [],
  );
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => tick((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => {
    if (seconds >= 300 && rec.current?.state === "recording")
      rec.current.stop();
  }, [seconds]);
  async function start() {
    setState("waiting");
    tick(0);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia(
        camera
          ? { video: { facingMode: { ideal: "environment" } } }
          : { audio: true },
      );
      if (!alive.current) return stopTracks();
      if (camera) {
        video.current.srcObject = stream.current;
        await video.current.play();
        setState("camera");
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((x) => MediaRecorder.isTypeSupported(x));
      if (!mimeType) throw Error();
      const recorder = (rec.current = new MediaRecorder(stream.current, {
          mimeType,
        })),
        chunks = [];
      let size = 0,
        failed = false;
      recorder.ondataavailable = (e) => {
        chunks.push(e.data);
        size += e.data.size;
        if (size > maxBytes && recorder.state === "recording") recorder.stop();
      };
      recorder.onerror = () => {
        failed = true;
        stopTracks();
        if (alive.current) setState("error");
      };
      recorder.onstop = () => {
        stopTracks();
        if (!alive.current || failed) return;
        const file = new File(
          chunks,
          "Voice message." + mimeType.split("/")[1].split(";")[0],
          { type: mimeType.split(";")[0] },
        );
        if (validMedia(file, "voice")) ready(file, "voice");
        else setState("error");
      };
      recorder.start(1000);
      setState("recording");
    } catch {
      stopTracks();
      if (alive.current) setState("error");
    }
  }
  function snap() {
    const el = video.current,
      canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d").drawImage(el, 0, 0);
    stopTracks();
    canvas.toBlob(
      (blob) => {
        if (!alive.current) return;
        if (blob)
          ready(
            new File([blob], "Camera.jpg", { type: "image/jpeg" }),
            "photo",
          );
        else setState("error");
      },
      "image/jpeg",
      0.87,
    );
  }
  return (
    <>
      {camera && (
        <video ref={video} hidden={state !== "camera"} muted playsInline />
      )}
      {state === "recording" ? (
        <button
          className="primary"
          onClick={() =>
            rec.current?.state === "recording" && rec.current.stop()
          }
        >
          <Square size={17} />
          {t("Stop recording", "रिकॉर्डिंग रोकें")} · {seconds}s / 300s
        </button>
      ) : state === "camera" ? (
        <button className="primary" onClick={snap}>
          {t("Take photo", "फ़ोटो लें")}
        </button>
      ) : (
        <button
          className="primary"
          disabled={state === "waiting"}
          onClick={start}
        >
          {camera ? <Camera /> : <Mic />}
          {camera
            ? t("Open camera", "कैमरा खोलें")
            : t("Record voice", "आवाज़ रिकॉर्ड करें")}
        </button>
      )}
      {state === "error" && (
        <p role="alert">
          {t(
            "Check device permission and browser support.",
            "डिवाइस की अनुमति और ब्राउज़र सपोर्ट जाँचें।",
          )}
        </p>
      )}
    </>
  );
}
