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
        "Sign in with email or Google. Choose a name and a unique username of 8–32 characters. Start with an English letter, then use letters, digits or underscores. You can copy your username from Profile.",
        "ईमेल या Google से साइन इन करें। नाम और 8 से 32 अक्षरों का यूज़रनेम चुनें। अंग्रेज़ी अक्षर से शुरुआत करें, फिर अंग्रेज़ी अक्षर, अंक या अंडरस्कोर इस्तेमाल करें। प्रोफ़ाइल से यूज़रनेम कॉपी कर सकते हैं।",
      ),
    ],
    [
      t("How do I start a chat?", "नई चैट कैसे शुरू करें?"),
      t(
        "Choose New chat, enter the full username with or without @, and select Search by username. Capitalization doesn’t matter. Check the name before choosing Start chat.",
        "नई चैट में पूरा यूज़रनेम @ के साथ या बिना डालें और यूज़रनेम से खोजें चुनें। बड़े या छोटे अक्षरों से फ़र्क नहीं पड़ता। नाम जाँचकर चैट शुरू करें।",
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
      t("Voice and video calls", "वॉइस और वीडियो कॉल"),
      t(
        "Keep Snapgram open on both devices. In a chat, choose the phone or camera button and allow access. The other person can accept or decline. If a call fails, check permissions and try a different network.",
        "दोनों डिवाइस पर Snapgram खुला रखें। चैट में फ़ोन या कैमरा चुनें और अनुमति दें। दूसरा व्यक्ति कॉल स्वीकार या अस्वीकार कर सकता है। कॉल न लगे तो अनुमति जाँचें और दूसरा नेटवर्क आज़माएँ।",
      ),
    ],
    [
      t("Messaging and keyboard shortcuts", "मैसेज और कीबोर्ड शॉर्टकट"),
      t(
        "Enter sends, Shift + Enter adds a line, and Escape closes a panel. Text and emoji are supported. File sharing and GIFs are unavailable.",
        "Enter से भेजें, Shift + Enter से नई लाइन जोड़ें और Escape से पैनल बंद करें। टेक्स्ट और इमोजी उपलब्ध हैं। फ़ाइलें और GIF उपलब्ध नहीं हैं।",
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
