import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { BillingButton } from "@/components/actions";
import type { SubscriptionState } from "@/lib/api";
import { withLocale, type Locale } from "@/i18n/routing";
import styles from "./plans.module.css";

// Mirror packages/billing/plans.py in both the public comparison and the account page.
const plans = [
  {
    name: "Free", price: "$0", credits: "150",
    en: ["5 Agent runs per day", "1 daily brief", "10 alerts per month", "Email and push notifications"],
    zh: ["每天运行 Agent 5 次", "每日 1 份简报", "每月 10 条提醒", "邮件和应用推送"]
  },
  {
    name: "Pro", price: "$29.90", credits: "3,000",
    en: ["50 Agent runs per day", "Options data", "100 alerts per month", "Telegram, email and push notifications"],
    zh: ["每天运行 Agent 50 次", "期权数据", "每月 100 条提醒", "Telegram、邮件和应用推送"]
  },
  {
    name: "Max", price: "$199", credits: "15,000",
    en: ["200 Agent runs per day", "X, on-chain, Coinglass and Glassnode data", "iMessage and Slack", "Advanced backtesting and private playbooks"],
    zh: ["每天运行 Agent 200 次", "X、链上、Coinglass 和 Glassnode 数据", "iMessage 和 Slack", "高级回测和私有策略手册"]
  },
  {
    name: "Invite Preview", price: "$0", credits: "300",
    en: ["20 Agent runs per day", "50 alerts per month", "Telegram, email and push notifications", "Basic backtesting"],
    zh: ["每天运行 Agent 20 次", "每月 50 条提醒", "Telegram、邮件和应用推送", "基础回测"]
  },
  {
    name: "Enterprise", price: null, credits: "50,000",
    en: ["All data sources and API access", "100 reports per day", "10,000 alerts per month", "Dedicated support"],
    zh: ["全部数据源及 API 访问", "每天 100 份报告", "每月 10,000 条提醒", "专属支持"]
  }
] as const;

type PlanName = typeof plans[number]["name"];

function PlanAction({ name, locale, subscription }: { name: PlanName; locale: Locale; subscription?: SubscriptionState }) {
  const zh = locale === "zh";
  if (name === "Invite Preview") return <span>{zh ? "仅限邀请" : "By invitation"}</span>;
  if (subscription) {
    if (name === "Free") return <span>{zh ? "默认套餐" : "Default plan"}</span>;
    return (
      <BillingButton
        plan={name}
        checkoutMode={subscription.checkout_mode === "payment_link" && !subscription.payment_links[name] ? "session" : subscription.checkout_mode}
        billingMode={subscription.billing_mode}
      />
    );
  }

  if (name === "Enterprise") {
    return <a href="mailto:hello@puregamma.ai">{zh ? "联系我们" : "Contact us"} <ArrowUpRight size={16} aria-hidden /></a>;
  }
  const label = name === "Free" ? (zh ? "免费开始" : "Start free") : (zh ? `升级 ${name}` : `Upgrade to ${name}`);
  return <Link href={withLocale(locale, "/billing")}>{label} <ArrowUpRight size={16} aria-hidden /></Link>;
}

export function PlanGrid({ locale, subscription }: { locale: Locale; subscription?: SubscriptionState }) {
  const zh = locale === "zh";
  return (
    <div className={subscription ? styles.accountPlans : styles.publicPlans}>
      {plans.filter(plan => !subscription || plan.name !== "Invite Preview").map(plan => (
        <article key={plan.name} className={styles.plan} data-featured={plan.name === "Pro"}>
          <div className={styles.heading}>
            <h2>{plan.name}</h2>
            {subscription?.plan === plan.name && <span className={styles.tag}>{zh ? "当前套餐" : "Current plan"}</span>}
          </div>
          <div className={styles.price}>
            {plan.price ?? (zh ? "定制" : "Custom")}
            {plan.price && <small>{zh ? "/ 月" : "/ mo"}</small>}
          </div>
          <p>{zh ? `每月 ${plan.credits} Credits` : `${plan.credits} credits / month`}</p>
          <ul>
            {plan[locale].map(feature => (
              <li key={feature}><Check size={16} aria-hidden /><span>{feature}</span></li>
            ))}
          </ul>
          <div className={styles.action}>
            <PlanAction name={plan.name} locale={locale} subscription={subscription} />
          </div>
        </article>
      ))}
    </div>
  );
}
