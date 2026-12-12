"use client";

import { accountReturnPath } from "@/lib/account-return";
import { useState } from "react";
import { AccountLink, EmailField, SignInOptions } from "../account-fields";
import styles from "../auth.module.css";
import { Loader2 } from "lucide-react";
import { AuthLegalNotice } from "@/components/auth-legal-notice";
import { PasswordInput } from "@/components/password-input";
import { CaptchaModal } from "@/components/captcha-modal";
import type { CaptchaResult } from "@/components/puzzle-captcha";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { emailLogin, extractApiError, googleLogin, resendVerificationEmail } from "@/lib/api";
import { t } from "@/lib/translations";
import { Button } from "@/components/ui";

export default function LoginPage() {
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verifyError, setVerifyError] = useState("");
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

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || busy) return;
    setError("");
    setVerifyError("");
    openCaptcha();
  };

  const handleCaptchaSolved = async (result: CaptchaResult) => {
    setBusy(true);
    setCaptchaError("");
    try {
      await emailLogin(email.trim(), password, { captcha_id: result.captchaId, captcha_offset: result.offset });
      setCaptchaOpen(false);
      window.location.href = accountReturnPath() ?? `/${locale}/chat`;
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
        if (apiError.status === 403) {
          setVerifyError(email.trim());
        } else if (apiError.code === "INVALID_EMAIL") setError(t(locale, "common.auth.invalidEmail"));
        else if (apiError.status === 429) setError(zh ? "尝试过于频繁，请稍后再试" : "Too many attempts. Please try again later.");
        else {
          setError(t(locale, "common.auth.invalidCredentials"));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setVerifyError("");
    try {
      await resendVerificationEmail(verifyError);
      setError(t(locale, "common.auth.verificationResent"));
    } catch {
      setError(zh ? "发送失败，请稍后重试" : "Failed to send");
    }
  };

  return (
    <>
      <section className={styles.card}>
        <h1>{t(locale, "common.auth.loginTitle")}</h1>
        <div className={styles.body}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {verifyError && (
            <div role="alert" className={styles.error}>
              <p>{t(locale, "common.auth.emailNotVerified")}</p>
              <Button variant="ghost" type="button" onClick={resend}>
                {t(locale, "common.auth.resendVerification")}
              </Button>
            </div>
          )}
          <form onSubmit={handleEmailLogin} className={styles.form}>
            <EmailField locale={locale} value={email} onChange={setEmail} />
            <div className={styles.field}>
              <div className={styles.passwordLabel}>
                <label htmlFor="account-password">{t(locale, "common.auth.passwordPlaceholder")}</label>
                <AccountLink locale={locale} to="/forgot-password">{t(locale, "common.auth.forgotPassword")}</AccountLink>
              </div>
              <PasswordInput
                id="account-password"
                value={password}
                onChange={setPassword}
                placeholder={t(locale, "common.auth.passwordPlaceholder")}
                autoComplete="current-password"
              />
            </div>
            <Button variant="primary" type="submit" disabled={busy || !email || !password}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t(locale, "common.auth.emailLogin")}
            </Button>
          </form>
          <SignInOptions locale={locale} busy={busy} onGoogle={handleGoogleLogin} onError={setError} />
        </div>
        <footer className={styles.footer}>
          <p>
            {t(locale, "common.auth.noAccount")}{" "}
            <AccountLink locale={locale} to="/signup">{t(locale, "common.auth.signUpLink")}</AccountLink>
          </p>
          <AuthLegalNotice locale={locale} mode="login" />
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
