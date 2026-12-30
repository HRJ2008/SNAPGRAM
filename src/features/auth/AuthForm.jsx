import { useEffect, useRef, useState } from "react";
import { Mail } from "lucide-react";
import "./auth.css";
import { signInWithGoogle, requestEmailCode, verifyEmailCode } from "./auth";
import { useApp } from "../../ui";
import { db, googleEnabled } from "../../lib/supabase";
import { isAndroid } from "../../lib/platform";

export default function AuthForm() {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");

  const [verifying, setVerifying] = useState(false);
  const [digits, setDigits] = useState(Array(6).fill(""));
  const [cooldown, setCooldown] = useState(0);
  const resendAt = useRef(0);
  const firstDigit = useRef(null);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => {
      setCooldown(
        Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)),
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const unavailable = t(
    "Sign-in isn’t configured yet.",
    "साइन इन का सेटअप अभी पूरा नहीं हुआ है।",
  );

  async function run(action) {
    if (busy) return;
    setNotice("");
    setBusy(action);
    try {
      if (!db) {
        setNotice(
          action === "send"
            ? t(
                "Email sign-in isn’t configured. No code was sent.",
                "ईमेल साइन इन का सेटअप पूरा नहीं हुआ है। कोड नहीं भेजा गया।",
              )
            : unavailable,
        );
        return;
      }
      if (action === "google") {
        if (!(await googleEnabled())) {
          setNotice(
            t(
              "Google sign-in is unavailable. Please use email.",
              "Google साइन इन उपलब्ध नहीं है। ईमेल का इस्तेमाल करें।",
            ),
          );
          return;
        }
        await signInWithGoogle();
      } else if (action === "send") {
        const address = email.trim();
        await requestEmailCode(address);
        setEmail(address);
        setDigits(Array(6).fill(""));
        resendAt.current = Date.now() + 60_000;
        setCooldown(60);
        setVerifying(true);
        firstDigit.current?.focus();
      } else {
        await verifyEmailCode(email.trim(), digits.join(""));
      }
    } catch (error) {
      // Never show raw provider errors, which can include request details.
      if (action === "google" && isAndroid && error.code === "CANCELLED") return;
      if (error.status === 429 || error.code === "over_email_send_rate_limit") {
        setNotice(
          t(
            "Too many attempts. Please wait and try again.",
            "कुछ देर रुककर दोबारा कोशिश करें।",
          ),
        );
      } else if (action === "google" && isAndroid) {
        setNotice(t(
          "Google sign-in couldn’t finish. Try again or use an email code below.",
          "Google से साइन इन नहीं हुआ। फिर कोशिश करें या नीचे ईमेल कोड का इस्तेमाल करें।",
        ));
      } else if (action === "verify" && error.code === "otp_expired") {
        setNotice(
          t(
            "Invalid or expired code. Check the latest email or request a new code.",
            "कोड गलत है या उसकी समय सीमा खत्म हो गई है। नया कोड माँगें।",
          ),
        );
        firstDigit.current?.focus();
      } else if (action === "send") {
        setNotice(
          t(
            "Couldn’t send a code. Check the email address and try again.",
            "कोड नहीं भेज पाए। ईमेल पता जाँचकर फिर कोशिश करें।",
          ),
        );
      } else {
        setNotice(
          t(
            "Sign-in failed. Please try again.",
            "साइन इन नहीं हुआ। फिर कोशिश करें।",
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function fillDigits(input, index, value) {
    const numbers = value.replace(/\D/g, "").slice(0, 6);
    if (value && !numbers) return;
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    if (!numbers) next[index] = "";
    else {
      for (let i = 0; i < numbers.length && start + i < 6; i++)
        next[start + i] = numbers[i];
    }
    setDigits(next);
    if (db) setNotice("");
    input.parentElement.children[Math.min(start + numbers.length, 5)].focus();
  }

  return (
    <section className="intro signin">
      <div className="signin-body">
        <h1>{t("Welcome to Snapgram", "Snapgram में आपका स्वागत है")}</h1>
        <p>{t("Sign in to start chatting.", "चैट शुरू करने के लिए साइन इन करें।")}</p>
        <button
          type="button"
          className="secondary google-button"
          disabled={!!busy}
          onClick={() => run("google")}
        >
          <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.5 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.17 3.57-8.86Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.96-1.07 7.93-2.87l-3.87-3a7.25 7.25 0 0 1-10.84-3.8H1.23v3.09A12 12 0 0 0 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.22 14.33a7.3 7.3 0 0 1 0-4.66V6.58H1.23a12 12 0 0 0 0 10.84Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.42-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.23 6.58l3.99 3.09A7.2 7.2 0 0 1 12 4.75Z"
            />
          </svg>
          {busy === "google"
            ? t("Connecting...", "कनेक्ट हो रहा है...")
            : t("Continue with Google", "Google से आगे बढ़ें")}
        </button>

        <div className="signin-divider">{t("or", "या")}</div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(verifying ? "verify" : "send");
          }}
        >
          <h2>
            {verifying
              ? t("Enter your code", "कोड डालें")
              : t("Enter your email", "अपना ईमेल डालें")}
          </h2>
          {verifying ? (
            <>
              <p className="otp-email" role="status">
                {t(
                  "Enter the 6-digit code sent to ",
                  "इस ईमेल पर भेजा गया 6 अंकों का कोड डालें — ",
                )}
                <bdi>{email}</bdi>
                {t(". It expires in 10 minutes.", "। यह 10 मिनट तक मान्य है।")}
              </p>
              <div
                className="otp-boxes"
                role="group"
                aria-label={t("Verification code", "वेरिफ़िकेशन कोड")}
              >
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={index === 0 ? firstDigit : undefined}
                    aria-label={t("Digit ", "अंक ") + (index + 1)}
                    autoFocus={index === 0}
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    inputMode="numeric"
                    pattern="[0-9]"
                    required
                    value={digit}
                    readOnly={!!busy}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => e.target.select()}
                    onChange={(e) =>
                      fillDigits(e.target, index, e.target.value)
                    }
                    onPaste={(e) => {
                      e.preventDefault();
                      fillDigits(
                        e.target,
                        index,
                        e.clipboardData.getData("text"),
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" && !digit && index > 0) {
                        e.preventDefault();
                        fillDigits(e.target, index - 1, "");
                      }
                    }}
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              <p>
                {t(
                  "We’ll send a verification code to your email.",
                  "हम आपके ईमेल पर एक वेरिफ़िकेशन कोड भेजेंगे।",
                )}
              </p>
              <div className="signin-field">
                <Mail size={21} />
                <input
                  required
                  type="email"
                  readOnly={!!busy}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-label={t("Email address", "ईमेल पता")}
                  placeholder={t("Email address", "ईमेल पता")}
                />
              </div>
            </>
          )}
          <button
            className="primary signin-submit"
            disabled={!!busy || (verifying && (!db || digits.includes("")))}
          >
            {busy === "send"
              ? t("Sending…", "भेज रहे हैं…")
              : busy === "verify"
                ? t("Verifying…", "जाँच रहे हैं…")
                : verifying
                  ? t("Verify OTP", "OTP जाँचें")
                  : t("Send OTP", "OTP भेजें")}
          </button>
          {verifying && (
            <div className="otp-actions">
              <button
                type="button"
                className="link"
                disabled={!!busy || cooldown > 0}
                onClick={() => run("send")}
              >
                {t("Resend OTP", "OTP दोबारा भेजें")}
                {cooldown > 0 && ` (${cooldown}s)`}
              </button>
              <button
                className="link"
                disabled={!!busy}
                type="button"
                onClick={() => {
                  setVerifying(false);
                  setDigits(Array(6).fill(""));
                  setNotice("");
                }}
              >
                {t("Change email", "ईमेल बदलें")}
              </button>
            </div>
          )}
        </form>
        {notice && <p role="alert">{notice}</p>}
      </div>
    </section>
  );
}
