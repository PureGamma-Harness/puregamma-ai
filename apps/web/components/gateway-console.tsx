"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, Copy, CreditCard, KeyRound, List, Pause, Play, RefreshCw, Trash2, Wallet } from "lucide-react";
import { UsagePanel } from "@/components/usage-panel";
import { changeGatewayKeyStatus, createGatewayKey, createGatewayTopup, rotateGatewayKey, type GatewayDashboard, type GatewayKey, type GatewayRequest, type GatewayUsage } from "@/lib/api";
import { withLocale, type Locale } from "@/i18n/routing";
import { useGatewayBaseUrl } from "@/lib/gateway-base-url";
import styles from "./gateway-console.module.css";

type Props = {
  locale: Locale;
  dashboard: GatewayDashboard;
  initialKeys: GatewayKey[];
  keyLimit: number;
  keysUnavailable?: boolean;
  initialRequests: GatewayRequest[];
  requestsUnavailable?: boolean;
  initialUsage: GatewayUsage;
};

const money = (value: string) => `$${Number(value || 0).toFixed(4)}`;
const signedMoney = (value: string) => `${Number(value) < 0 ? "−" : "+"}$${Math.abs(Number(value)).toFixed(4)}`;

export function GatewayConsole({ locale, dashboard, initialKeys, keyLimit, keysUnavailable, initialRequests, requestsUnavailable, initialUsage }: Props) {
  const gatewayBaseUrl = useGatewayBaseUrl();
  const zh = locale === "zh";
  const [keys, setKeys] = useState(initialKeys);
  const [oneTimeKey, setOneTimeKey] = useState<{ id: string; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [topupAmount, setTopupAmount] = useState(dashboard.wallet.topup_min_usd);
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMessage, setTopupMessage] = useState("");
  const [keyMessage, setKeyMessage] = useState("");
  const usedKeys = keys.filter((key) => key.status !== "revoked").length;
  const wallet = dashboard.wallet;

  const copyKey = async () => {
    if (!oneTimeKey) return;
    try {
      await navigator.clipboard.writeText(oneTimeKey.value);
      setKeyMessage(zh ? "已复制，请保存密钥。" : "Key copied. Save it now.");
    } catch {
      setKeyMessage(zh ? "请选中并手动复制密钥。" : "Select and copy the key manually.");
    }
  };
  const create = async () => {
    setBusy(true);
    setKeyMessage("");
    try {
      const created = await createGatewayKey(zh ? "默认密钥" : "Default key");
      setKeys((current) => [created.api_key, ...current]);
      setOneTimeKey({ id: created.api_key.id, value: created.key });
    } catch {
      setKeyMessage(zh ? `无法创建密钥。每个账户可保留 ${keyLimit} 个未撤销密钥。` : `Could not create the key. Each account can keep up to ${keyLimit} non-revoked keys.`);
    } finally { setBusy(false); }
  };
  const topup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTopupBusy(true);
    setTopupMessage("");
    try {
      const checkout = await createGatewayTopup(topupAmount, locale);
      window.location.assign(checkout.checkout_url);
    } catch {
      setTopupMessage(zh ? `无法开始充值。请输入 $${wallet.topup_min_usd}–$${wallet.topup_max_usd} 范围内的金额，最多两位小数。` : `Could not start the top-up. Enter $${wallet.topup_min_usd}–$${wallet.topup_max_usd} with at most two decimals.`);
    } finally { setTopupBusy(false); }
  };
  const update = async (key: GatewayKey, action: GatewayKey["status"] | "rotate") => {
    setBusy(true);
    setKeyMessage("");
    try {
      if (action === "rotate") {
        const replacement = await rotateGatewayKey(key.id);
        setKeys((current) => [replacement.api_key, ...current.map((item) => item.id === key.id ? { ...item, status: "revoked" as const } : item)]);
        setOneTimeKey({ id: replacement.api_key.id, value: replacement.key });
      } else {
        await changeGatewayKeyStatus(key.id, action);
        setKeys((current) => current.map((item) => item.id === key.id ? { ...item, status: action } : item));
        if (action === "revoked" && oneTimeKey?.id === key.id) setOneTimeKey(null);
      }
    } catch {
      setKeyMessage(zh ? "操作失败，请刷新后重试。" : "The operation failed. Refresh and try again.");
    } finally { setBusy(false); }
  };

  if (dashboard.unavailable) {
    return <section className={styles.console} role="status">
      <div className={styles.card}>
        <h2>{zh ? "Gateway 当前不可用" : "Gateway is unavailable here"}</h2>
        <p className={styles.helper}>{zh ? "请确认此环境已启用 Gateway，并使用已登录账户访问。模型目录和接入说明仍可查看。" : "Check that Gateway is enabled for this deployment and that you are signed in. The model directory and integration guide remain available."}</p>
        <Link href={withLocale(locale, "/api")} className={styles.link}>{zh ? "查看模型目录" : "Explore the model directory"} <ArrowRight size={15} aria-hidden /></Link>
      </div>
    </section>;
  }

  return <div className={styles.console}>
    <nav className={styles.contents} aria-label={zh ? "开发者控制台导航" : "Developer console navigation"}>
      <a href="#wallet"><Wallet size={16} aria-hidden />{zh ? "预付钱包" : "Prepaid wallet"}</a>
      <a href="#keys"><KeyRound size={16} aria-hidden />{zh ? "API 密钥" : "API keys"}</a>
      <a href="#usage"><Activity size={16} aria-hidden />{zh ? "用量与请求" : "Usage & requests"}</a>
    </nav>

    <section id="wallet" tabIndex={-1} aria-labelledby="wallet-heading" className={styles.section}>
      <div className={styles.wallet}>
        <div className={styles.balance}>
          <h2 id="wallet-heading"><Wallet size={18} aria-hidden />{zh ? "API 可用余额" : "API balance"}</h2>
          <p className={styles.amount}>{money(wallet.available_balance_usd)}</p>
          <p className={styles.balanceNote}>{zh ? "账户以美元预付 API 费用。会员订阅单独计费。" : "Prepay API calls in USD. Your membership is billed separately."}</p>
          <p className={styles.accountStatus}><span aria-hidden />{dashboard.account.status === "active" ? (zh ? "Gateway 已启用" : "Gateway active") : (zh ? "Gateway 已暂停" : "Gateway suspended")}</p>
          {dashboard.subscription.plan && <Link href={withLocale(locale, "/billing")} className={styles.membership}>{zh ? "会员方案" : "Membership"} · {dashboard.subscription.plan} <ArrowRight size={14} aria-hidden /></Link>}
        </div>
        <form className={styles.topup} onSubmit={topup}>
          <h3>{zh ? "充值 API 余额" : "Add API balance"}</h3>
          <p className={styles.helper}>{zh ? "Stripe 确认付款后，实付美元将按 1:1 计入钱包。" : "Once Stripe confirms payment, each dollar paid adds one dollar to your API wallet."}</p>
          <label htmlFor="gateway-topup">{zh ? "充值金额（USD）" : "Top-up amount (USD)"}</label>
          <div className={styles.formRow}>
            <div className={styles.amountInput}><span aria-hidden>$</span><input id="gateway-topup" value={topupAmount} onChange={(event) => setTopupAmount(event.target.value)} type="number" inputMode="decimal" min={wallet.topup_min_usd} max={wallet.topup_max_usd} step="0.01" required aria-describedby="gateway-topup-range" /></div>
            <button className={styles.primary} disabled={topupBusy} type="submit"><CreditCard size={16} aria-hidden />{topupBusy ? (zh ? "正在打开…" : "Opening…") : (zh ? "前往 Stripe 付款" : "Pay with Stripe")}</button>
          </div>
          <small id="gateway-topup-range">{zh ? "单次范围" : "Per top-up"} ${wallet.topup_min_usd}–${wallet.topup_max_usd}</small>
          {topupMessage && <p role="status" className={styles.feedback}>{topupMessage}</p>}
        </form>
      </div>
      <dl className={styles.metrics}>
        <div><dt>{zh ? "今日消费" : "Today’s spend"}</dt><dd>{money(dashboard.spend_usd.today)}</dd></div>
        <div><dt>{zh ? "本月消费" : "Month to date"}</dt><dd>{money(dashboard.spend_usd.month)}</dd></div>
        <div><dt>{zh ? "累计消费" : "Lifetime spend"}</dt><dd>{money(dashboard.spend_usd.lifetime)}</dd></div>
        <div><dt>{zh ? "月度限额" : "Monthly limit"}</dt><dd>{Number(dashboard.account.monthly_spend_limit_usd) > 0 ? money(dashboard.account.monthly_spend_limit_usd) : (zh ? "不限额" : "Unlimited")}</dd></div>
      </dl>
      <details className={styles.ledger}>
        <summary>
          <h3><List size={17} aria-hidden />{zh ? "余额记录" : "Wallet activity"}<span aria-hidden>⌄</span></h3>
        </summary>
        {dashboard.wallet_ledger.length ? <ul className={styles.rows}>{dashboard.wallet_ledger.map((entry) => {
          const credit = Boolean(entry.topup_intent_id) || entry.entry_type === "topup" || entry.entry_type === "topup_credit";
          const usage = Boolean(entry.gateway_request_log_id) || entry.entry_type === "usage" || entry.entry_type === "request_debit";
          return <li key={entry.id}>
            <div className={styles.record}>{Number(entry.amount_usd) >= 0 ? <ArrowDownLeft size={17} aria-hidden /> : <ArrowUpRight size={17} aria-hidden />}<div><strong>{credit ? (zh ? "Stripe 充值" : "Stripe top-up") : usage ? (zh ? "API 调用" : "API usage") : entry.entry_type}</strong><small>{new Date(entry.created_at).toLocaleString(locale)}</small></div></div>
            <div className={styles.numeric}><strong>{signedMoney(entry.amount_usd)}</strong><small>{zh ? "余额" : "Balance"} {money(entry.balance_after_usd)}</small></div>
          </li>;
        })}</ul> : <p className={styles.empty}>{zh ? "暂无充值或用量。充值到账和 API 调用会显示在这里。" : "No wallet activity. Confirmed top-ups and API usage will appear here."}</p>}
      </details>
    </section>

    <section id="keys" tabIndex={-1} aria-labelledby="keys-heading" className={`${styles.card} ${styles.section}`}>
      <div className={styles.headingRow}>
        <div><h2 id="keys-heading">{zh ? "API 密钥" : "API keys"}</h2><p className={styles.helper}>{keysUnavailable ? (zh ? "暂时无法读取密钥列表，请刷新重试。" : "The list of keys is unavailable. Refresh to try again.") : (zh ? `已使用 ${usedKeys} / ${keyLimit} 个密钥名额。` : `${usedKeys} of ${keyLimit} key slots in use.`)}</p></div>
        <button type="button" className={styles.primary} onClick={create} disabled={busy || keysUnavailable || usedKeys >= keyLimit}><KeyRound size={16} aria-hidden />{zh ? "创建密钥" : "Create key"}</button>
      </div>
      <div className={styles.base}><span>Base URL</span><code>{gatewayBaseUrl}</code></div>
      {oneTimeKey && <div className={styles.secret} role="status">
        <strong>{zh ? "仅显示一次，请保存此密钥。" : "Shown once. Save this key now."}</strong>
        <div><code>{oneTimeKey.value}</code><button type="button" className={styles.secondary} onClick={() => void copyKey()}><Copy size={15} aria-hidden />{zh ? "复制" : "Copy"}</button></div>
      </div>}
      {keyMessage && <p role="status" className={styles.feedback}>{keyMessage}</p>}
      {keys.length ? <ul className={styles.keyList}>{keys.map((key) => <li key={key.id} className={styles.keyRow}>
        <div className={styles.identity}><div><strong>{key.name}</strong><span data-state={key.status} className={styles.badge}>{zh ? ({active: "启用", paused: "暂停", revoked: "已撤销"}[key.status]) : key.status}</span></div><code>{key.prefix}…{key.last_four}</code></div>
        <div className={styles.keyField}><small>RPM</small><strong>{key.rate_limit_rpm}</strong></div>
        <div className={styles.keyField}><small>{zh ? "最后调用" : "Last used"}</small><span>{key.last_used_at ? new Date(key.last_used_at).toLocaleString(locale) : "—"}</span></div>
        {key.status !== "revoked" && <div className={styles.keyActions} role="group" aria-label={key.name}>
          {key.status === "active" ? <button type="button" title={zh ? "暂停" : "Pause"} aria-label={zh ? "暂停" : "Pause"} disabled={busy} onClick={() => void update(key, "paused")}><Pause size={16} aria-hidden /></button> : <button type="button" title={zh ? "恢复" : "Resume"} aria-label={zh ? "恢复" : "Resume"} disabled={busy} onClick={() => void update(key, "active")}><Play size={16} aria-hidden /></button>}
          <button type="button" title={zh ? "轮换" : "Rotate"} aria-label={zh ? "轮换" : "Rotate"} disabled={busy} onClick={() => void update(key, "rotate")}><RefreshCw size={16} aria-hidden /></button>
          <button type="button" title={zh ? "撤销" : "Revoke"} aria-label={zh ? "撤销" : "Revoke"} disabled={busy} onClick={() => void update(key, "revoked")}><Trash2 size={16} aria-hidden /></button>
        </div>}
      </li>)}</ul> : !keysUnavailable && <p className={styles.empty}>{zh ? "尚未创建 API 密钥。创建后即可使用 OpenAI SDK。" : "No API keys yet. Create a key to use the OpenAI SDK."}</p>}
    </section>

    <section id="usage" tabIndex={-1} aria-label={zh ? "用量与请求" : "Usage and requests"} className={styles.section}>
      <UsagePanel locale={locale} initialUsage={initialUsage} />
      <div className={styles.history}>
        <section className={styles.card}><h2>{zh ? "模型使用" : "Model usage"}</h2>
          {dashboard.models.length ? <ul className={styles.rows}>{dashboard.models.map((model) => <li key={model.model}>
            <div><strong>{model.model}</strong><small>{model.requests} {zh ? "次请求" : "requests"} · {(model.input_tokens + model.output_tokens).toLocaleString(locale)} tokens</small></div><strong className={styles.numeric}>{money(model.cost_usd)}</strong>
          </li>)}</ul> : <p className={styles.empty}>{zh ? "暂无模型用量。完成调用后会在这里汇总。" : "No model usage. Completed calls will appear here."}</p>}
        </section>
        <section className={styles.card}><h2>{zh ? "最近请求" : "Recent requests"}</h2>
          {initialRequests.length ? <ul className={styles.rows}>{initialRequests.map((item) => <li key={item.id}>
            <div><strong>{item.model}</strong><small>{item.input_tokens} in / {item.output_tokens} out · {item.latency_ms}ms</small></div>
            <div className={styles.numeric}><span className={styles.badge} data-state={item.http_status >= 200 && item.http_status < 300 ? "active" : "failed"}>{item.http_status}</span><small>{money(item.cost_usd)}</small></div>
          </li>)}</ul> : <p className={styles.empty}>{requestsUnavailable ? (zh ? "暂时无法读取请求记录，请刷新重试。" : "Request history is unavailable. Refresh to try again.") : (zh ? "暂无调用记录。请求历史不会保存提示词内容。" : "No requests yet. Request history does not store the contents of your prompts.")}</p>}
        </section>
      </div>
    </section>
  </div>;
}
