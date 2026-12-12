import { accountReturnPath } from "@/lib/account-return";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Chrome, Loader2 } from "lucide-react";
import { Button } from "@/components/ui";
import { WalletLoginButtons } from "@/components/wallet-login-buttons";
import { withLocale, type Locale } from "@/i18n/routing";
import { t } from "@/lib/translations";
import styles from "./auth.module.css";

export function EmailField({ locale, value, onChange }: {
  locale: Locale;
  value: string;
  onChange: (value: string) => void;
}) {
  const label = t(locale, "common.auth.emailPlaceholder");
  return (
    <div className={styles.field}>
      <label htmlFor="account-email">{label}</label>
      <input
        id="account-email"
        type="email"
        autoComplete="email"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="name@example.com"
        required
      />
    </div>
  );
}

export function SignInOptions({ locale, busy, onGoogle, onError }: {
  locale: Locale;
  busy: boolean;
  onGoogle: () => void;
  onError: (message: string) => void;
}) {
  return (
    <div className={styles.providers}>
      <span className={styles.divider}>{t(locale, "common.auth.orContinueWith")}</span>
      <Button variant="secondary" type="button" disabled={busy} onClick={onGoogle}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Chrome size={16} aria-hidden />}
        {t(locale, "common.auth.googleLogin")}
      </Button>
      <WalletLoginButtons locale={locale} onError={onError} />
      <p className={styles.helper}>{t(locale, "common.auth.walletSignInHint")}</p>
    </div>
  );
}


// Between account forms, preserve the intended destination but never pass
// verification or password-reset tokens to another screen.
export function AccountLink({ locale, to, children }: {
  locale: Locale;
  to: "/login" | "/signup" | "/verify-email" | "/forgot-password";
  children: ReactNode;
}) {
  const [returnTo, setReturnTo] = useState("");
  useEffect(() => {
    setReturnTo(accountReturnPath() ?? "");
  }, []);
  const pathname = withLocale(locale, to);
  return <Link href={returnTo ? { pathname, query: { returnTo } } : pathname}>{children}</Link>;
}
