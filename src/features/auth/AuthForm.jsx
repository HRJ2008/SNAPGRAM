import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { authenticate } from "./auth";
import { useApp } from "../../ui";

export default function AuthForm({ back }) {
  const { t } = useApp();
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit(e) {
    e.preventDefault();
    const { email, password, display } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    if (signup && !display.trim())
      return setNotice(t("Enter your name.", "अपना नाम दर्ज करें।"));
    setBusy(true);
    setNotice("");
    try {
      const data = await authenticate({ email, password, display }, signup);
      if (!data.session) {
        setSignup(false);
        setNotice(
          t(
            "Check your inbox for a confirmation link, then sign in.",
            "ईमेल में पुष्टि लिंक देखें, फिर साइन इन करें।",
          ),
        );
      }
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }
  const title = signup
    ? t("Create account", "खाता बनाएँ")
    : t("Sign in", "साइन इन करें");
  return (
    <form className="stack auth" onSubmit={submit}>
      <button type="button" className="link inline" onClick={back}>
        <ArrowLeft size={17} />
        {t("Back", "वापस")}
      </button>
      <h1>{title}</h1>
      {signup && (
        <label>
          {t("Display name", "नाम")}
          <input name="display" autoComplete="name" required maxLength={60} />
        </label>
      )}
      <label>
        {t("Email", "ईमेल")}
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        {t("Password", "पासवर्ड")}
        <input
          name="password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 8 : 1}
        />
      </label>
      {notice && <p role="status">{notice}</p>}
      <button className="primary" disabled={busy}>
        {title}
        <ArrowRight size={20} />
      </button>
      <button
        type="button"
        disabled={busy}
        className="link"
        onClick={() => {
          setSignup(!signup);
          setNotice("");
        }}
      >
        {signup
          ? t("Already registered? Sign in", "पहले से खाता है? साइन इन करें")
          : t("Create a new account", "नया खाता बनाएँ")}
      </button>
    </form>
  );
}
