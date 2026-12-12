"use client";

import { useState } from "react";
import { AccountLink, EmailField } from "../account-fields";
import styles from "../auth.module.css";
import { Loader2 } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { forgotPassword } from "@/lib/api";
import { t } from "@/lib/translations";
import { Button } from "@/components/ui";

export default function ForgotPasswordPage() {
  const locale = useLocale();
  const zh = locale === "zh";
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setBusy(true);
    setFailed(false);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card}>
      <h1>{t(locale, "common.auth.forgotPasswordTitle")}</h1>
      <div className={styles.body}>
        {sent ? (
          <p role="status" className={styles.notice}>{t(locale, "common.auth.resetLinkSent")}</p>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <p className={styles.notice}>{t(locale, "common.auth.forgotPasswordDescription")}</p>
            {failed && <p role="alert" className={styles.error}>{zh ? "发送失败，请稍后重试" : "Failed to send the reset link. Please try again later."}</p>}
            <EmailField locale={locale} value={email} onChange={setEmail} />
            <Button variant="primary" type="submit" disabled={busy || !email}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t(locale, "common.auth.sendResetLink")}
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
