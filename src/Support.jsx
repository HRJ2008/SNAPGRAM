import { useState } from "react";
import { Download, Mail } from "lucide-react";
import { makeArchive } from "./features/media/media";
import MediaPicker from "./features/media/MediaPicker";
import { useApp } from "./ui";
import { isAndroid } from "./lib/platform";

const address =
  import.meta.env.VITE_SUPPORT_EMAIL?.trim() || "harshrajjha2008@gmail.com";
const mailto = `mailto:${address}?subject=Snapgram%20support`;

export default function Support() {
  const { t } = useApp();
  const [issue, setIssue] = useState("");
  const [files, setFiles] = useState([]);
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState("");
  const emailDraft = issue.trim()
    ? `${mailto}&body=${encodeURIComponent(issue)}`
    : mailto;
  async function download() {
    try {
      const archive = await makeArchive(issue, files);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(archive);
      link.download = "snapgram-support.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      setStatus(
        t(
          "Download requested. Nothing was submitted.",
          "डाउनलोड शुरू किया गया। कुछ भी नहीं भेजा गया।",
        ),
      );
    } catch {
      setStatus(t("Could not create the file.", "फ़ाइल नहीं बन पाई।"));
    }
  }
  return (
    <div className="stack">
      <p>
        {t("Email us at ", "हमें ईमेल करें ")}
        {isAndroid ? (
          <strong>{address}</strong>
        ) : (
          <a className="link" href={emailDraft}>
            {address}
          </a>
        )}
      </p>
      {!review ? (
        <>
          <label>
            {t("How can we help?", "हम कैसे मदद कर सकते हैं?")}
            <textarea
              rows="3"
              maxLength={1600}
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              placeholder={t(
                "Describe the problem in detail",
                "समस्या को विस्तार से समझाएँ",
              )}
            />
          </label>
          <MediaPicker files={files} onChange={setFiles} />
          <p>
            {t(
              "Remove private details from screenshots. This form creates a local draft only.",
              "स्क्रीनशॉट से निजी जानकारी हटा दें। यह फ़ॉर्म केवल लोकल ड्राफ़्ट बनाता है।",
            )}
          </p>
          <button
            className="primary"
            disabled={!issue.trim()}
            onClick={() => setReview(true)}
          >
            {t("Next", "आगे")}
          </button>
        </>
      ) : (
        <>
          <h3>{t("Review your draft", "ड्राफ़्ट की जाँच करें")}</h3>
          <div className="review">{issue}</div>
          <p>
            {t("Screenshots", "स्क्रीनशॉट")} · {files.length}
          </p>
          <button
            className="link"
            onClick={() => {
              setReview(false);
              setStatus("");
            }}
          >
            {t("Edit draft", "ड्राफ़्ट बदलें")}
          </button>
          <button className="primary" onClick={download}>
            <Download size={18} />
            {t("Download draft", "ड्राफ़्ट डाउनलोड करें")} (.zip)
          </button>
          {!isAndroid ? (
            <>
              <a className="secondary" href={emailDraft}>
                <Mail size={18} />
                {t("Open email app", "ईमेल ऐप खोलें")}
              </a>
              <p>
                {t(
                  "Attach screenshots manually and send from your email app.",
                  "ईमेल ऐप में स्क्रीनशॉट खुद जोड़ें और भेजें।",
                )}
              </p>
            </>
          ) : (
            <p>
              {t(
                "Send your draft to the address above using your email app.",
                "अपने ईमेल ऐप से ड्राफ़्ट ऊपर दिए गए पते पर भेजें।",
              )}
            </p>
          )}
          <span role="status">{status}</span>
        </>
      )}
    </div>
  );
}
