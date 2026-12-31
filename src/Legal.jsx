import { useApp } from "./ui";

function Section({ title, children }) {
  return (
    <section>
      <h3>{title}</h3>
      <p>{children}</p>
    </section>
  );
}

export function PrivacyPolicy() {
  const { t } = useApp();
  return (
    <div className="stack legal">
      <p>
        {t(
          "At Snapgram, we value your privacy and believe in transparency.",
          "Snapgram में हम आपकी प्राइवेसी को महत्व देते हैं और पारदर्शिता में विश्वास रखते हैं।",
        )}
      </p>
      <Section title={t("Personal Information", "व्यक्तिगत जानकारी")}>
        {t(
          "We use Supabase to process your email, authentication details, profile information and messages.",
          "हम आपके ईमेल, पहचान की पुष्टि से जुड़ी जानकारी, प्रोफ़ाइल और मैसेज को प्रोसेस करने के लिए Supabase का इस्तेमाल करते हैं।",
        )}
      </Section>
      <Section title={t("Profile Visibility", "आपकी प्रोफ़ाइल कौन देख सकता है")}>
        {t(
          "Signed-in users can find your name and username by searching for your exact username. Chat participants can view your profile and shared messages.",
          "साइन इन कर चुके लोग आपका पूरा यूज़रनेम खोजकर आपका नाम और यूज़रनेम देख सकते हैं। चैट में शामिल लोग आपकी प्रोफ़ाइल और साझा किए गए मैसेज देख सकते हैं।",
        )}
      </Section>
      <Section title={t("Messages and Security", "मैसेज और सुरक्षा")}>
        {t(
          "You can enable end-to-end encryption for new text you send in a chat from this browser. Verify device keys first. The operator can access standard messages, files, scheduled content and metadata.",
          "डिवाइस कुंजी जाँचकर नए टेक्स्ट का एन्क्रिप्शन चालू करें। सामान्य मैसेज, फ़ाइलें, शेड्यूल मैसेज और मेटाडेटा सेवा संचालक देख सकते हैं।",
        )}
      </Section>
      <Section title={t("Shared files and location", "फ़ाइलें और स्थान")}>
        {t(
          "When you send a file, voice recording, contact or location, Supabase stores it for the chat. Opening a map shares those coordinates with OpenStreetMap. View-once limits each recipient to one request. Recipients can save copies or screenshots. Expiry hides content before background cleanup removes it.",
          "भेजी गई फ़ाइलें, आवाज़, संपर्क और स्थान Supabase पर सेव होते हैं। नक्शा खोलने पर स्थान OpenStreetMap से साझा होता है। एक बार देखने की सुविधा हर सदस्य को एक अनुरोध देती है। स्क्रीनशॉट या कॉपी संभव हैं। समय पूरा होने के बाद सामग्री छिप जाती है और बाद में हटाई जाती है।",
        )}
      </Section>
      <Section title={t("Voice and Video Calls", "वॉइस और वीडियो कॉल")}>
        {t(
          "Calls use WebRTC, with Supabase processing connection details. Direct connections may reveal your IP address to other participants. Snapgram does not record calls.",
          "कॉल के लिए WebRTC का इस्तेमाल होता है और Supabase कनेक्शन की जानकारी प्रोसेस करता है। सीधे कनेक्शन में कॉल पर मौजूद दूसरे लोगों को आपका IP पता दिख सकता है। Snapgram कॉल रिकॉर्ड नहीं करता।",
        )}
      </Section>
      <Section title={t("Local Preferences", "स्थानीय प्राथमिकताएँ")}>
        {t(
          "Your browser stores preferences and queued messages. A chat export saves a readable file on your device.",
          "आपकी सेटिंग और भेजे जाने वाले मैसेज ब्राउज़र में सेव होते हैं। एक्सपोर्ट की गई चैट डिवाइस पर फ़ाइल के रूप में रहती है।",
        )}
      </Section>
    </div>
  );
}

export function TermsOfService() {
  const { t } = useApp();
  return (
    <div className="stack legal">
      <p>
        {t(
          "By using Snapgram, you agree to the following terms.",
          "Snapgram का इस्तेमाल करके आप इन शर्तों को स्वीकार करते हैं।",
        )}
      </p>
      <Section title={t("Responsible Use", "ज़िम्मेदारी से इस्तेमाल")}>
        {t(
          "Use Snapgram lawfully and respect the rights and privacy of others.",
          "Snapgram का इस्तेमाल कानून के अनुसार करें और दूसरों के अधिकारों और प्राइवेसी का सम्मान करें।",
        )}
      </Section>
      <Section title={t("Prohibited Activities", "प्रतिबंधित गतिविधियाँ")}>
        {t(
          "Spam, harassment, impersonation and other abusive activities are strictly prohibited.",
          "स्पैम भेजना, किसी को परेशान करना, किसी और की पहचान अपनाना और अन्य तरह का दुर्व्यवहार सख़्त मना है।",
        )}
      </Section>
      <Section title={t("Content Responsibility", "सामग्री की ज़िम्मेदारी")}>
        {t(
          "You are responsible for the content you share and must have permission to distribute it.",
          "आप जो सामग्री साझा करते हैं, उसकी ज़िम्मेदारी आपकी है। उसे बाँटने की अनुमति आपके पास होनी चाहिए।",
        )}
      </Section>
      <Section title={t("Data Backup", "डेटा का बैकअप")}>
        {t(
          "We recommend keeping separate copies of important messages, files and media.",
          "हमारा सुझाव है कि आप ज़रूरी मैसेज, फ़ाइलों और मीडिया की अलग कॉपी रखें।",
        )}
      </Section>
    </div>
  );
}
