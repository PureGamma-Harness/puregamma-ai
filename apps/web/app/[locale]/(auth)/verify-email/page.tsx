"use client";

import { useEffect, useState } from "react";
import { AccountLink, EmailField } from "../account-fields";
import styles from "../auth.module.css";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle, XCircle } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { emailVerify, resendVerificationEmail } from "@/lib/api";
import { t } from "@/lib/translations";
import { Button } from "@/components/ui";

export default function VerifyEmailPage() {
  const locale = useLocale();
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  const zh = locale === "zh";

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setStatus("error");
      setErrorMessage(t(locale, "common.auth.verifyEmailError"));
      return;
    }
    emailVerify(token)
      .then(() => {
        setStatus("success");
        setTimeout(() => router.push(`/${locale}/chat`), 3000);
      })
      .catch(() => {
        setStatus("error");
        setErrorMessage(t(locale, "common.auth.verifyEmailError"));
      });
  }, [locale, router]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail) return;
    setResending(true);
    try {
      await resendVerificationEmail(resendEmail);
      setResent(true);
    } catch {
      setErrorMessage(zh ? "发送失败，请稍后重试" : "Failed to send. Please try again later.");
    } finally {
      setResending(false);
    }
  };

  return (
    <section className={styles.card}>
      <h1>{t(locale, "common.auth.verifyEmailTitle")}</h1>
      <div className={styles.body} aria-live="polite">
        {status === "loading" ? (
          <div className={styles.status}>
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
            <p className={styles.notice}>{t(locale, "common.auth.verifyEmailDescription")}</p>
          </div>
        ) : status === "success" ? (
          <div className={styles.status}>
            <CheckCircle size={30} aria-hidden />
            <p className={styles.notice}>{t(locale, "common.auth.verifyEmailSuccess")}</p>
            <p className={styles.helper}>{zh ? "即将跳转到对话…" : "Redirecting to chat…"}</p>
          </div>
        ) : resent ? (
          <p className={styles.notice}>{t(locale, "common.auth.verificationResent")}</p>
        ) : (
          <form onSubmit={handleResend} className={styles.form}>
            <div className={styles.status}>
              <XCircle size={30} aria-hidden />
              <p className={styles.error}>{errorMessage}</p>
            </div>
            <EmailField locale={locale} value={resendEmail} onChange={setResendEmail} />
            <Button variant="primary" type="submit" disabled={resending || !resendEmail}>
              {resending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t(locale, "common.auth.resendVerification")}
            </Button>
          </form>
        )}
      </div>
      <footer className={styles.footer}>
        <AccountLink locale={locale} to="/login">{t(locale, "common.auth.signInLink")}</AccountLink>
      </footer>
    </section>
  );
}
