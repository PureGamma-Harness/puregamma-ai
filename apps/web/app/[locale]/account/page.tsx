"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Chrome, Key, Loader2, LogOut, MessageCircle, UserRound } from "lucide-react";
import Link from "next/link";
import { ResearchCard } from "@/components/puregamma";
import { PasswordInput } from "@/components/password-input";
import styles from "./account.module.css";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { withLocale } from "@/i18n/routing";
import { AuthResponse, changePassword, confirmIMessageVerification, getAgentQuota, getIMessageConfig, getMe, IMessageConfig, logout, requestIMessageVerification, setPassword } from "@/lib/api";
import { t } from "@/lib/translations";
import { Button } from "@/components/ui";

export default function AccountPage() {
  const locale = useLocale();
  const zh = locale === "zh";
  const router = useRouter();
  const [user, setUser] = useState<AuthResponse["user"] | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number | null; remaining: number | null; credit_balance: number } | null>(null);
  const [error, setError] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [imessageAddress, setIMessageAddress] = useState("");
  const [bindingStatus, setBindingStatus] = useState("");
  const [imessageConfig, setIMessageConfig] = useState<IMessageConfig | null>(null);
  const [bindChallenge, setBindChallenge] = useState("");
  const [bindCode, setBindCode] = useState("");
  const [quotaUnavailable, setQuotaUnavailable] = useState(false);
  useEffect(() => {
    let active = true;
    getMe().then(({ user }) => {
      if (active) setUser(user);
    }).catch(() => {
      if (active) setError(zh ? "暂时无法加载账户信息。" : "Account details are temporarily unavailable.");
    });
    getAgentQuota().then((usage) => {
      if (active) setQuota(usage);
    }).catch(() => {
      if (active) setQuotaUnavailable(true);
    });
    getIMessageConfig().then((config) => {
      if (active) setIMessageConfig(config);
    }).catch(() => {});
    return () => { active = false; };
  }, [zh]);
  // Account details and password settings replace a shorter loading skeleton.
  // Restore the deep link after those sections have taken their final height.
  const profileReady = Boolean(user || error);
  const bindingReady = Boolean(imessageConfig);
  useEffect(() => {
    if (!profileReady || window.location.hash !== "#imessage-bind") return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("imessage-bind")?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [profileReady, bindingReady, quota, quotaUnavailable]);
  const formatNumber = (n: string) => { const d = (n || "").replace(/\D/g, ""); return d.length === 11 && d.startsWith("1") ? `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}` : n; };
  const signOut = async () => {
    // Server-side logout is best-effort: always clear local state and leave,
    // even if the request fails (expired session, network error).
    try { await logout(); } catch { /* best effort */ }
    localStorage.removeItem("pg_user");
    router.replace(withLocale(locale, "/login"));
  };
  const requestBinding = async () => {
    setBindingStatus("");
    try {
      const result = await requestIMessageVerification(imessageAddress);
      setIMessageAddress(result.recipient);
      setBindChallenge(result.challenge_id);
      if (result.development_code) setBindCode(result.development_code);
      setBindingStatus(zh ? "验证码已通过 iMessage 发送，请输入收到的 6 位验证码。" : "A verification code was sent via iMessage. Enter the 6-digit code you received.");
    } catch (reason) { setBindingStatus(String(reason)); }
  };
  const confirmBinding = async () => {
    setBindingStatus("");
    try {
      const result = await confirmIMessageVerification(bindChallenge, bindCode);
      setIMessageConfig((c) => c ? { ...c, recipient: result.recipient, recipient_verified_at: result.recipient_verified_at } : c);
      setBindChallenge(""); setBindCode("");
      setBindingStatus(zh ? "iMessage 已验证并绑定。请用该地址向官方号码发消息。" : "iMessage verified and bound. Message the official number from this address.");
    } catch (reason) { setBindingStatus(String(reason)); }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPw || !newPw || newPw.length < 8) return;
    setPwBusy(true); setPwMsg("");
    try {
      const r = await changePassword(currentPw, newPw);
      setUser(r.user);
      setCurrentPw(""); setNewPw("");
      setPwMsg(t(locale, "common.auth.passwordChanged"));
    } catch { setPwMsg(zh ? "当前密码错误" : "Current password is incorrect"); }
    finally { setPwBusy(false); }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPw || newPw.length < 8) return;
    setPwBusy(true); setPwMsg("");
    try {
      const r = await setPassword(newPw);
      setUser(r.user);
      setNewPw("");
      setPwMsg(t(locale, "common.auth.passwordSet"));
    } catch { setPwMsg(zh ? "设置失败" : "Failed to set password"); }
    finally { setPwBusy(false); }
  };

  return <div className={styles.account}>
    <header className={styles.header}>
      <div>
        <p><UserRound size={16} aria-hidden />{zh ? "账户" : "Account"}</p>
        <h1>{zh ? "身份与用量" : "Identity and usage"}</h1>
      </div>
      <nav aria-label={zh ? "账单与用量" : "Billing and usage"}>
        <Link href={withLocale(locale, "/billing")}>{zh ? "会员账单" : "Membership billing"}</Link>
        <Link href={withLocale(locale, "/gateway#usage")}>{zh ? "API 用量" : "API usage"}</Link>
      </nav>
    </header>
    {error ? <div className="border border-status-negative p-4 text-sm text-status-negative rounded-xl">{error}</div> : null}
    {!user && !error ? <div className="grid gap-4 lg:grid-cols-2"><ResearchCard><div className="animate-pulse space-y-3"><div className="h-14 w-14 rounded-full bg-bg-panel-muted" /><div className="h-5 w-1/3 bg-bg-panel-muted" /><div className="h-4 w-1/2 bg-bg-panel-muted" /></div></ResearchCard><ResearchCard><div className="animate-pulse space-y-3"><div className="h-5 w-1/4 bg-bg-panel-muted" /><div className="h-16 bg-bg-panel-muted" /></div></ResearchCard></div> : null}
    {user ? <div className="grid gap-4 lg:grid-cols-2">
      <ResearchCard><div className="flex items-start gap-4">{user.avatar_url ? <span aria-label={user.name} className="h-14 w-14 shrink-0 rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${user.avatar_url})` }} /> : <div className="grid h-14 w-14 place-items-center rounded-full bg-bg-panel-muted"><UserRound className="h-6 w-6" /></div>}<div className="min-w-0"><h2 className="truncate text-lg font-semibold">{user.name}</h2><p className="truncate text-sm text-text-pg-muted">{user.email}</p><div className="mt-3 flex flex-wrap gap-2">{user.login_methods?.map((method) => <span key={method} className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-bg-panel-muted">{method === "google" ? <Chrome className="h-3 w-3" /> : null}{method === "email" ? <Key className="h-3 w-3" /> : null}{method}</span>)}{user.email_verified ? <span className="inline-flex items-center gap-1 px-2 py-1 text-xs text-status-positive rounded-lg bg-bg-panel-muted"><BadgeCheck className="h-3 w-3" />{zh ? "邮箱已验证" : "Email verified"}</span> : null}{user.has_password ? <span className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-bg-panel-muted"><Key className="h-3 w-3" />{zh ? "已设密码" : "Password set"}</span> : null}</div></div></div><dl className="mt-5 grid grid-cols-2 gap-px bg-border-pg text-sm rounded-xl overflow-hidden"><div className="bg-bg-panel p-3"><dt className="text-text-pg-muted">{zh ? "最近登录" : "Last login"}</dt><dd className="mt-1">{user.last_login_at ? new Date(user.last_login_at).toLocaleString(locale) : "-"}</dd></div><div className="bg-bg-panel p-3"><dt className="text-text-pg-muted">{zh ? "当前套餐" : "Current plan"}</dt><dd className="mt-1 font-semibold">{user.plan}</dd></div></dl></ResearchCard>
      <ResearchCard>
        <h2>{zh ? "Agent 用量" : "Agent usage"}</h2>
        <dl className={styles.quota}>
          <div><dt>{zh ? "今日已用" : "Used today"}</dt><dd>{quota?.used ?? "—"}</dd></div>
          <div><dt>{zh ? "今日剩余" : "Remaining today"}</dt><dd>{quota?.remaining ?? "—"}</dd></div>
          <div><dt>Credits</dt><dd>{quota?.credit_balance ?? user.credit_balance ?? "—"}</dd></div>
        </dl>
        {quotaUnavailable && <p role="status">{zh ? "暂时无法获取今日用量。" : "Daily usage is temporarily unavailable."}</p>}
        <Button variant="secondary" type="button" onClick={signOut} className="mt-5 gap-2">
          <LogOut className="h-4 w-4" aria-hidden />{zh ? "退出登录" : "Sign out"}
        </Button>
      </ResearchCard>
    </div> : null}

    {user && <ResearchCard>
      <h2>{user.has_password ? t(locale, "common.auth.changePasswordTitle") : t(locale, "common.auth.setPasswordTitle")}</h2>
      <p className="mt-1 text-sm text-text-pg-muted">{user.has_password
        ? (zh ? "输入当前密码和新密码以修改。" : "Enter your current password and a new password to change.")
        : t(locale, "common.auth.setPasswordDescription")}</p>
      <form onSubmit={user.has_password ? handleChangePassword : handleSetPassword} className={styles.passwords}>
        {user.has_password && <div>
          <label htmlFor="current-password">{t(locale, "common.auth.currentPassword")}</label>
          <PasswordInput id="current-password" autoComplete="current-password" value={currentPw}
            onChange={setCurrentPw} placeholder={t(locale, "common.auth.currentPassword")} />
        </div>}
        <div>
          <label htmlFor="new-password">{t(locale, "common.auth.newPassword")}</label>
          <PasswordInput id="new-password" autoComplete="new-password" minLength={8}
            value={newPw} onChange={setNewPw} placeholder={t(locale, "common.auth.newPassword")} />
        </div>
        <Button variant="primary" type="submit" disabled={pwBusy}>
          {pwBusy && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
          {user.has_password ? t(locale, "common.auth.changePasswordBtn") : t(locale, "common.auth.setPasswordBtn")}
        </Button>
      </form>
      {pwMsg && <p role="status" className="mt-3 text-sm text-text-pg-muted">{pwMsg}</p>}
    </ResearchCard>}

    <ResearchCard id="imessage-bind"><div className="flex items-start gap-3"><MessageCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /><div className="min-w-0"><h2 className="font-semibold">{zh ? "绑定 iMessage Agent" : "Bind iMessage Agent"}</h2><p className="mt-1 text-sm text-text-pg-muted">{zh ? "填写 iMessage 手机号（E.164 格式）或 Apple ID 邮箱，我们会通过 iMessage 发送 6 位验证码，验证后完成绑定。只有该地址向 PureGamma AI 发消息时才会进入你的 Agent 和记忆；其他地址不回复。" : "Enter an iMessage phone number (E.164) or Apple ID email. We send a 6-digit code via iMessage; verify it to finish binding. Only messages from this address enter your Agent memory; other senders receive no reply."}</p></div></div>{user && imessageConfig ? <div className="mt-3 bg-bg-panel-muted p-3 rounded-lg"><div className="text-xs uppercase tracking-wider text-text-pg-muted">{zh ? "官方 iMessage 号码" : "Official iMessage number"}</div><div className="mt-1 text-lg font-semibold tracking-wide">{formatNumber(imessageConfig.official_number)}</div><p className="mt-1 text-xs text-text-pg-muted">{zh ? "绑定你的手机号或 Apple ID 后，用 iMessage 向此号码发消息即可与 Agent 对话；每日简报也会通过它推送。" : "Bind your phone or Apple ID, then send an iMessage to this number to chat with your Agent. Daily briefs are also pushed from it."}</p>{imessageConfig.recipient ? <p className="mt-2 text-xs text-status-positive">{zh ? "当前绑定：" : "Currently bound: "}{imessageConfig.recipient}{imessageConfig.recipient_verified_at ? (zh ? "（已验证）" : " (verified)") : (zh ? "（未验证）" : " (unverified)")}</p> : null}</div> : null}<div className="mt-4 flex gap-3"><input className="min-w-0 flex-1 border border-border-pg bg-bg-panel-muted px-3 py-2 text-sm text-text-pg placeholder:text-text-pg-dim outline-none focus:border-border-pg-strong rounded-lg" aria-label={zh ? "iMessage 手机号或邮箱" : "iMessage phone number or email"} value={imessageAddress} onChange={(event) => setIMessageAddress(event.target.value)} placeholder="+12135550123 or name@icloud.com" /><Button variant="secondary" type="button" onClick={requestBinding} className="px-3 py-2 text-sm rounded-lg">{zh ? "发送验证码" : "Send code"}</Button></div>{bindChallenge ? <div className="mt-3 flex gap-3"><input className="w-36 min-w-0 border border-border-pg bg-bg-panel-muted px-3 py-2 text-sm text-text-pg placeholder:text-text-pg-dim outline-none focus:border-border-pg-strong rounded-lg" aria-label={zh ? "验证码" : "Verification code"} value={bindCode} onChange={(event) => setBindCode(event.target.value)} inputMode="numeric" maxLength={6} placeholder="000000" /><Button variant="secondary" type="button" onClick={confirmBinding} disabled={!bindCode} className="px-3 py-2 text-sm rounded-lg">{zh ? "确认绑定" : "Verify & bind"}</Button></div> : null}{bindingStatus ? <p className="mt-3 text-sm text-text-pg-muted">{bindingStatus}</p> : null}</ResearchCard>
  </div>;
}
