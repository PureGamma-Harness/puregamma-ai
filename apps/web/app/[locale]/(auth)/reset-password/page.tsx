"use client";

import { useEffect, useState } from "react";
import { AccountLink } from "../account-fields";
import styles from "../auth.module.css";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle, XCircle } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { PasswordInput } from "@/components/password-input";
import { extractApiError, resetPassword } from "@/lib/api";
import { t, type TranslationKey } from "@/lib/translations";
import { Button } from "@/components/ui";

const PASSWORD_RULE_KEYS: Record<string, TranslationKey> = {
  length: "common.auth.passwordTooShort",
  common: "common.auth.passwordTooCommon",
  letter: "common.auth.passwordNeedLetter",
  digit: "common.auth.passwordNeedDigit",
  uppercase: "common.auth.passwordNeedUppercase",
};

export default function ResetPasswordPage() {
  const locale = useLocale();
  const zh = locale === "zh";
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"loading" | "form" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const tokenParam = new URLSearchParams(window.location.search).get("token");
    if (!tokenParam) { setStatus("error"); setErrorMsg(t(locale, "common.auth.resetLinkInvalid")); return; }
    setToken(tokenParam);
    setStatus("form");
  }, [locale]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || password.length < 8) return;
    setBusy(true);
    setErrorMsg("");
    try {
      await resetPassword(token, password);
      setStatus("success");
      setTimeout(() => router.push(`/${locale}/chat`), 3000);
    } catch (err: unknown) {
      const apiError = extractApiError(err);
      if (apiError.code === "INVALID_OR_EXPIRED_TOKEN") {
        setStatus("error");
        setErrorMsg(t(locale, "common.auth.resetLinkInvalid"));
      } else if (apiError.code === "PASSWORD_TOO_WEAK") {
        const ruleKey = apiError.rule ? PASSWORD_RULE_KEYS[apiError.rule] : undefined;
        setErrorMsg(ruleKey ? t(locale, ruleKey) : apiError.message || t(locale, "common.auth.passwordTooShort"));
      } else if (apiError.status === 429) {
        setErrorMsg(zh ? "操作过于频繁，请稍后再试" : "Too many attempts. Please try again later.");
      } else {
        setErrorMsg(t(locale, "common.auth.resetPasswordFailed"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card}>
      <h1>{t(locale, "common.auth.resetPasswordTitle")}</h1>
      <div className={styles.body} aria-live="polite">
        {status === "loading" ? (
          <Loader2 className="mx-auto h-8 w-8 animate-spin" aria-hidden />
        ) : status === "success" ? (
          <div className={styles.status}>
            <CheckCircle size={30} aria-hidden />
            <p className={styles.notice}>{t(locale, "common.auth.resetPasswordSuccess")}</p>
          </div>
        ) : status === "error" ? (
          <div className={styles.status}>
            <XCircle size={30} aria-hidden />
            <p className={styles.error}>{errorMsg}</p>
            <AccountLink locale={locale} to="/forgot-password">{t(locale, "common.auth.forgotPasswordTitle")}</AccountLink>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            {errorMsg && <p role="alert" className={styles.error}>{errorMsg}</p>}
            <div className={styles.field}>
              <label htmlFor="new-password">{t(locale, "common.auth.newPassword")}</label>
              <PasswordInput id="new-password" value={password} onChange={setPassword} placeholder={t(locale, "common.auth.newPassword")} minLength={8} autoComplete="new-password" />
              <p className={styles.helper}>{t(locale, "common.auth.passwordRequirements")}</p>
            </div>
            <Button variant="primary" type="submit" disabled={busy || !password || password.length < 8}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t(locale, "common.auth.resetPasswordTitle")}
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
