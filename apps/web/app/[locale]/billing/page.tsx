import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, WalletCards } from "lucide-react";
import { PortalButton, SubscriptionLifecycleButton } from "@/components/actions";
import { CreditUsageChart } from "@/components/charts";
import { PGTable } from "@/components/pg-table";
import { Badge, EmptyState, ErrorState, PlanBadge, StatusDot } from "@/components/puregamma";
import { getBillingBudget, getBillingCredits, getBillingRewards, getBillingSubscription } from "@/lib/api";
import { formatDateTime } from "@/lib/formatters";
import { localizedMetadata } from "@/lib/metadata";
import { getMessageNamespace } from "@/lib/translations";
import { isLocale, type Locale, withLocale } from "@/i18n/routing";
import { PlanGrid } from "../pricing/plan-grid";
import styles from "../pricing/plans.module.css";

const statusLabels: Record<string, string> = {
  active: "生效中",
  trialing: "试用中",
  canceled: "已取消",
  paused: "已暂停",
  past_due: "付款逾期",
  unpaid: "未付款",
  incomplete: "等待付款",
  incomplete_expired: "付款已过期",
  inactive: "未生效",
  free: "免费",
  none: "未订阅"
};

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale = isLocale(params.locale) ? params.locale : "en";
  return localizedMetadata(locale, "billing", "/billing");
}

export default async function BillingPage({ params }: { params: { locale: Locale } }) {
  const locale = params.locale;
  const zh = locale === "zh";
  const copy = getMessageNamespace(locale, "billing");
  const [subscription, credits, budget, rewards] = await Promise.all([
    getBillingSubscription(locale),
    getBillingCredits(locale),
    getBillingBudget(locale),
    getBillingRewards(locale)
  ]);
  const usageChart = credits.usage_history.slice(0, 8).map((item, index) => ({ date: String(index + 1), value: Math.abs(item.credits_delta) }));
  const status = subscription.subscription_status;
  const statusLabel = zh ? statusLabels[status] ?? status : status;
  const provider = subscription.account?.auth_provider;
  const accountSource = provider === "google" ? copy.accountSources.google : provider === "email" ? copy.accountSources.email : provider;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <div className={styles.label}><WalletCards size={18} aria-hidden />{zh ? "会员账单" : "Membership billing"}</div>
          <h1>{copy.title}</h1>
          <p>{zh ? "查看会员套餐、剩余 Credits 与自动化任务预算。" : "Check your plan, remaining credits and automation budgets."}</p>
        </div>
        <div className={styles.actions}>
          <PortalButton />
          <Link href={withLocale(locale, "/gateway")}>{zh ? "API 充值与用量" : "API wallet and usage"}<ArrowUpRight size={16} aria-hidden /></Link>
        </div>
      </header>
      {subscription.unavailable || budget.unavailable || rewards.unavailable ? (
        <ErrorState title={copy.billingUnavailable} description={copy.billingUnavailableDesc} />
      ) : null}

      <section className={styles.panel} aria-label={copy.summary.subscription}>
        <dl className={styles.summary}>
          <div>
            <dt>{copy.summary.currentPlan}</dt>
            <dd>{subscription.unavailable ? "—" : <PlanBadge locale={locale} plan={subscription.plan} />}</dd>
          </div>
          <div>
            <dt>{copy.summary.subscription}</dt>
            <dd>{subscription.unavailable ? "—" : statusLabel}</dd>
          </div>
          <div>
            <dt>{copy.summary.creditBalance}</dt>
            <dd><strong>{subscription.unavailable ? "—" : subscription.credit_balance.toLocaleString(locale)}</strong></dd>
          </div>
          <div>
            <dt>{copy.summary.periodEnd}</dt>
            <dd>{subscription.current_period_end ? formatDateTime(locale, subscription.current_period_end) : "—"}</dd>
          </div>
          <div><dt>{copy.summary.accountSource}</dt><dd>{accountSource || "—"}</dd></div>
        </dl>
        {subscription.cancel_at_period_end && subscription.cancel_at ? (
          <p className="mt-4"><Badge tone="neutral"><StatusDot tone="amber" />{copy.cancelAtPeriodEnd.replace("{date}", formatDateTime(locale, subscription.cancel_at))}</Badge></p>
        ) : null}
        {subscription.subscription_status === "active" ? (
          <div className={styles.meta}>
            <SubscriptionLifecycleButton mode={subscription.cancel_at_period_end ? "reactivate" : "cancel"} />
            {!subscription.cancel_at_period_end && <span className={styles.note}>{copy.cancelWarning}</span>}
          </div>
        ) : null}
      </section>

      <PlanGrid locale={locale} subscription={subscription} />

      <div className={styles.split}>
        <section className={styles.panel}>
          <h2 className="mb-3">{copy.summary.creditUsage}</h2>
          {usageChart.length ? <CreditUsageChart data={usageChart} /> : <EmptyState title={copy.noUsage} description={copy.noUsageDesc} />}
        </section>
        <section className={styles.panel}>
          <div className={styles.heading}>
            <h2>{copy.budgetsTitle}</h2>
            <span className={styles.tag}>{copy.hardStop}</span>
          </div>
          {budget.budgets.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[580px] text-sm">
                <thead className="text-left text-xs">
                  <tr><th className="py-2">{copy.automation}</th><th>{copy.thisMonth}</th><th>{copy.nextEstimate}</th><th>{copy.status}</th></tr>
                </thead>
                <tbody>
                  {budget.budgets.map(item => (
                    <tr key={item.automation_key} className="border-t border-border-pg">
                      <td className="py-3">{item.automation_key}</td>
                      <td>{item.monthly_used} / {item.monthly_limit}</td>
                      <td>{item.next_estimated_credits ?? "—"} Credits</td>
                      <td>
                        <Badge tone={item.paused || !item.enabled ? "amber" : "emerald"}>
                          {item.paused ? copy.paused : item.enabled ? copy.active : copy.disabled}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="mt-3"><EmptyState title={copy.noBudgets} description={copy.noBudgetsDesc} /></div>}
        </section>
      </div>
      <section className={styles.panel}>
        <h2 className="mb-3">{copy.rewardHistory}</h2>
        {rewards.rewards.length ? (
          <ul>
            {rewards.rewards.slice(0, 8).map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 border-t border-border-pg py-3 text-sm">
                <div>
                  {item.reward_type}
                  <p className={styles.note}>{item.source} · {formatDateTime(locale, item.created_at)}</p>
                </div>
                <span className="text-status-positive">+{item.credits}</span>
              </li>
            ))}
          </ul>
        ) : <EmptyState title={copy.noRewards} description={copy.noRewardsDesc} />}
      </section>
      <section className={styles.panel}>
        <h2 className="mb-3">{copy.summary.usageHistory}</h2>
        <PGTable
          columns={[
            { key: "action", header: copy.usageTable.action, render: item => item.action },
            { key: "delta", header: copy.usageTable.delta, render: item => <span className={item.credits_delta > 0 ? "text-status-positive" : "text-status-negative"}>{item.credits_delta}</span> },
            { key: "balance", header: copy.usageTable.balanceAfter, render: item => item.balance_after },
            { key: "created", header: copy.usageTable.created, render: item => formatDateTime(locale, item.created_at) }
          ]}
          rows={credits.usage_history}
          empty={<p className={styles.note}>{copy.noUsage}</p>}
        />
      </section>
    </div>
  );
}
