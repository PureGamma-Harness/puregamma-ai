"use client";

import { useState } from "react";
import { AccountLink, EmailField, SignInOptions } from "../account-fields";
import styles from "../auth.module.css";
import { Loader2 } from "lucide-react";
import { AuthLegalNotice } from "@/components/auth-legal-notice";
import { PasswordInput } from "@/components/password-input";
import { CaptchaModal } from "@/components/captcha-modal";
import type { CaptchaResult } from "@/components/puzzle-captcha";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { emailRegister, extractApiError, googleLogin } from "@/lib/api";
import { t } from "@/lib/translations";
import { Button } from "@/components/ui";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

export default function SignUpPage() {
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const [captchaError, setCaptchaError] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaRetry, setCaptchaRetry] = useState(0);
  const zh = locale === "zh";

  const handleGoogleLogin = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await googleLogin(locale);
      window.location.href = result.auth_url;
    } catch {
      setError(t(locale, "common.auth.googleCallbackError"));
      setBusy(false);
    }
  };

  const openCaptcha = () => {
    setCaptchaError("");
    setCaptchaKey((key) => key + 1);
    setCaptchaOpen(true);
  };

  const handleEmailRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || busy) return;
    if (!EMAIL_RE.test(email.trim())) { setError(t(locale, "common.auth.invalidEmail")); return; }
    setError("");
    openCaptcha();
  };

  const handleCaptchaSolved = async (result: CaptchaResult) => {
    setBusy(true);
    setCaptchaError("");
    try {
      await emailRegister(email.trim(), password, name, locale, { captcha_id: result.captchaId, captcha_offset: result.offset });
      setCaptchaOpen(false);
      setSuccess(true);
    } catch (err: unknown) {
      const apiError = extractApiError(err);
      if (apiError.code === "CAPTCHA_FAILED") {
        // Same puzzle stays valid for a few attempts: just reset the slider.
        setCaptchaError(t(locale, "common.auth.captchaFailed"));
        setCaptchaRetry((key) => key + 1);
      } else if (apiError.code === "CAPTCHA_REQUIRED" || apiError.code === "CAPTCHA_EXPIRED" || apiError.code === "CAPTCHA_UNAVAILABLE") {
        setCaptchaError(t(locale, "common.auth.captchaExpired"));
        setCaptchaKey((key) => key + 1);
      } else {
        setCaptchaOpen(false);
        if (apiError.status === 409) setError(t(locale, "common.auth.emailAlreadyRegistered"));
        else if (apiError.code === "INVALID_EMAIL") setError(t(locale, "common.auth.invalidEmail"));
        else if (apiError.code === "PASSWORD_TOO_WEAK") setError(apiError.message || t(locale, "common.auth.passwordTooShort"));
        else if (apiError.status === 429) setError(zh ? "操作过于频繁，请稍后再试" : "Too many attempts. Please try again later.");
        else setError(zh ? "注册失败，请稍后重试" : "Registration failed. Please try again later.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (success) {
    return (
      <section className={styles.card}>
        <h1>{t(locale, "common.auth.verifyEmailTitle")}</h1>
        <div className={styles.body} role="status">
          <p className={styles.notice}>{t(locale, "common.auth.registerSuccess")}</p>
          <p className={styles.helper}>{t(locale, "common.auth.checkSpamFolder")}</p>
        </div>
        <footer className={styles.footer}>
          <AccountLink locale={locale} to="/verify-email">{t(locale, "common.auth.resendVerification")}</AccountLink>
          <AccountLink locale={locale} to="/login">{t(locale, "common.auth.signInLink")}</AccountLink>
        </footer>
      </section>
    );
  }

  return (
    <>
      <section className={styles.card}>
        <h1>{t(locale, "common.auth.registerTitle")}</h1>
        <div className={styles.body}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <form onSubmit={handleEmailRegister} className={styles.form}>
            <div className={styles.field}>
              <label htmlFor="account-name">
                {t(locale, "common.auth.namePlaceholder")} {zh ? "（可选）" : "(optional)"}
              </label>
              <input id="account-name" type="text" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <EmailField locale={locale} value={email} onChange={setEmail} />
            <div className={styles.field}>
              <label htmlFor="account-password">{t(locale, "common.auth.passwordPlaceholder")}</label>
              <PasswordInput
                id="account-password"
                value={password}
                onChange={setPassword}
                placeholder={t(locale, "common.auth.passwordPlaceholder")}
                minLength={8}
                autoComplete="new-password"
              />
              <p className={styles.helper}>{t(locale, "common.auth.passwordRequirements")}</p>
            </div>
            <Button variant="primary" type="submit" disabled={busy || !email || !password}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t(locale, "common.auth.emailRegister")}
            </Button>
          </form>
          <SignInOptions locale={locale} busy={busy} onGoogle={handleGoogleLogin} onError={setError} />
        </div>
        <footer className={styles.footer}>
          <p>
            {t(locale, "common.auth.hasAccount")}{" "}
            <AccountLink locale={locale} to="/login">{t(locale, "common.auth.signInLink")}</AccountLink>
          </p>
          <AuthLegalNotice locale={locale} mode="signup" />
        </footer>
      </section>
      <CaptchaModal
        open={captchaOpen}
        busy={busy}
        error={captchaError}
        resetKey={captchaKey}
        retryToken={captchaRetry}
        onSolved={handleCaptchaSolved}
        onClose={() => setCaptchaOpen(false)}
        onRefresh={() => setCaptchaError("")}
        labels={{
          title: t(locale, "common.auth.captchaModalTitle"),
          verifying: t(locale, "common.auth.captchaVerifying"),
          instruction: t(locale, "common.auth.captchaInstruction"),
          success: t(locale, "common.auth.captchaSuccess"),
          drag: t(locale, "common.auth.captchaDrag")
        }}
      />
    </>
  );
}
