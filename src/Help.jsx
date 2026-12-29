import { useState } from "react";
import { Headphones, ChevronDown } from "lucide-react";
import { useApp } from "./ui";

export default function Help() {
  const { open, t } = useApp();
  const [term, setTerm] = useState("");
  const topics = [
    [
      t("Getting started", "शुरू करें"),
      t(
        "Sign in with email or Google. On your first visit, enter a name and choose a unique Snapgram ID with 8–32 digits. You can copy your ID from Profile.",
        "ईमेल या Google से साइन इन करें। पहली बार नाम और 8 से 32 अंकों की अलग Snapgram आईडी चुनें। प्रोफ़ाइल से आईडी कॉपी कर सकते हैं।",
      ),
    ],
    [
      t("How do I start a chat?", "नई चैट कैसे शुरू करें?"),
      t(
        "Choose New chat, enter the full Snapgram ID and select Search by ID. Check the name before choosing Start chat.",
        "नई चैट में पूरी Snapgram आईडी डालें और आईडी से खोजें चुनें। नाम जाँचकर चैट शुरू करें।",
      ),
    ],
    [
      t("Signing in and confirming your email", "साइन इन और ईमेल की पुष्टि"),
      t(
        "Enter your email and select Send OTP. Type or paste the six-digit code from your email. You can also use Google when available.",
        "ईमेल डालें और OTP भेजें चुनें। ईमेल में मिला छह अंकों का कोड लिखें या पेस्ट करें। उपलब्ध होने पर Google भी इस्तेमाल कर सकते हैं।",
      ),
    ],
    [
      t("Where are messages stored?", "मैसेज कहाँ सेव होते हैं?"),
      t(
        "Chats are stored in Supabase. Messages are not end-to-end encrypted.",
        "चैट Supabase में सेव होती हैं। मैसेज एंड-टू-एंड एन्क्रिप्टेड नहीं हैं।",
      ),
    ],
    [
      t("Messaging and keyboard shortcuts", "मैसेज और कीबोर्ड शॉर्टकट"),
      t(
        "Enter sends, Shift + Enter adds a line, and Escape closes a panel. Text and emoji are supported. Calls, file sharing and GIFs are unavailable.",
        "Enter से भेजें, Shift + Enter से नई लाइन जोड़ें और Escape से पैनल बंद करें। टेक्स्ट और इमोजी उपलब्ध हैं। कॉल, फ़ाइलें और GIF उपलब्ध नहीं हैं।",
      ),
    ],
    [
      t("Language and accessibility", "भाषा और ऐक्सेसिबिलिटी"),
      t(
        "Use Settings to change language, increase contrast or manage animations. Preferences are saved in this browser.",
        "सेटिंग्स में भाषा, कंट्रास्ट और एनिमेशन बदलें। बदलाव इस ब्राउज़र में सेव होंगे।",
      ),
    ],
    [
      t("Chats are not updating", "चैट अपडेट नहीं हो रही"),
      t("Check your connection and refresh.", "कनेक्शन जाँचें और पेज रीफ़्रेश करें।"),
    ],
  ].filter((row) =>
    row.join(" ").toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <div className="stack">
      <input
        type="search"
        aria-label={t("Search help", "मदद खोजें")}
        placeholder={t("Search help topics", "मदद केंद्र में खोजें")}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <div>
        {topics.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronDown size={18} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
        {!topics.length && (
          <p>
            {t(
              "No matching topics. Try another search.",
              "कोई विषय नहीं मिला। फिर से खोजें।",
            )}
          </p>
        )}
      </div>
      <button className="primary" onClick={() => open("support")}>
        <Headphones size={19} />
        {t("Contact support", "सपोर्ट से संपर्क करें")}
      </button>
    </div>
  );
}
