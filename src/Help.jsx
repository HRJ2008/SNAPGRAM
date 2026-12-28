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
        "Choose a language on the welcome screen and select Agree and continue. Local demo opens sample chats. Connected installations ask you to sign in.",
        "स्वागत स्क्रीन पर भाषा चुनें और आगे बढ़ें। लोकल डेमो में उदाहरण चैट खुलेंगी। कनेक्टेड ऐप में साइन इन करें।",
      ),
    ],
    [
      t("How do I start a chat?", "नई चैट कैसे शुरू करें?"),
      t(
        "Choose New chat above the chat list. In the demo, name a local conversation. In connected mode, enter a Snapgram ID shared by another user from their profile.",
        "चैट लिस्ट के ऊपर नई चैट चुनें। डेमो में चैट का नाम लिखें। कनेक्टेड ऐप में दूसरे यूज़र की प्रोफ़ाइल से मिली Snapgram आईडी डालें।",
      ),
    ],
    [
      t("Signing in and confirming your email", "साइन इन और ईमेल की पुष्टि"),
      t(
        "Use your email and password on a connected installation. After registration, open the confirmation link if prompted. Phone registration is unavailable.",
        "कनेक्टेड ऐप में ईमेल और पासवर्ड का उपयोग करें। ज़रूरत हो तो रजिस्ट्रेशन के बाद पुष्टि लिंक खोलें। फ़ोन से रजिस्ट्रेशन उपलब्ध नहीं है।",
      ),
    ],
    [
      t("Where are messages stored?", "मैसेज कहाँ सेव होते हैं?"),
      t(
        "Local demo data stays in this browser. Anyone using the same browser profile can access it. Connected chats are stored in Supabase. Messages are not end-to-end encrypted.",
        "डेमो डेटा इस ब्राउज़र में रहता है और इसी ब्राउज़र प्रोफ़ाइल का उपयोग करने वाले इसे देख सकते हैं। कनेक्टेड चैट Supabase में सेव होती हैं। मैसेज एंड-टू-एंड एन्क्रिप्टेड नहीं हैं।",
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
      t(
        "Check your connection and refresh. Local demo chats never send messages to other people.",
        "कनेक्शन जाँचें और पेज रीफ़्रेश करें। लोकल डेमो में मैसेज दूसरे लोगों तक नहीं जाते।",
      ),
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
