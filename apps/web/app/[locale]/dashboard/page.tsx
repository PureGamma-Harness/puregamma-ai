import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./dashboard.module.css";
import { GlobalMarketTerminal } from "@/components/global-market-terminal";
import { HyperliquidMarketPanel } from "@/components/hyperliquid-market-panel";
import { Markdown } from "@/components/markdown";
import { TodayActivity } from "@/components/today-activity";
import { EmptyState, ErrorState } from "@/components/puregamma";
import { TerminalPanel } from "@/components/terminal/editorial";
import { IntelligenceHero } from "@/components/terminal/intelligence-hero";

import { PortfolioNav } from "@/components/terminal/portfolio-nav";
import type { MarketStatus } from "@/lib/chrono";
import { ChronoSlices } from "@/components/chrono/chrono-slices";
import { getDashboard, type ReportRow } from "@/lib/api";
import { localizedMetadata } from "@/lib/metadata";
import { getMessageNamespace } from "@/lib/translations";
import { isLocale, type Locale, withLocale } from "@/i18n/routing";

function fmtDate(value: string, locale: Locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", { month: "short", day: "numeric" });
}

function isFreshMarketBrief(report: ReportRow): boolean {
  if (!new Set(["daily_market_report", "crypto_daily"]).has(report.report_type)) return false;
  const createdAt = new Date(report.created_at).getTime();
  return Number.isFinite(createdAt) && Date.now() - createdAt <= 36 * 60 * 60 * 1000;
}

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale = isLocale(params.locale) ? params.locale : "en";
  return localizedMetadata(locale, "dashboard", "/dashboard");
}

export default async function DashboardPage({ params }: { params: { locale: Locale } }) {
  const locale = params.locale;
  const zh = locale === "zh";
  const copy = getMessageNamespace(locale, "dashboard");
  const { market, subscription, reports } = await getDashboard(locale);

  const status: MarketStatus = (market as { unavailable?: boolean }).unavailable ? "waiting" : (market.mockMode ? "stale" : "live");
  const liveAssets = typeof market.live_assets === "number" ? market.live_assets : null;
  const recentReports: ReportRow[] = Array.isArray(reports.reports) ? reports.reports.slice(0, 4) : [];
  // An archived report must never be displayed as the dashboard's current
  // market thesis.  Users can still inspect it in Research Desk with an
  // explicit stale label.
  const latest = reports.reports.find(isFreshMarketBrief);
  const dataAsOf = market.assets.reduce<string | null>((latestTimestamp, asset) => {
    if (!asset.timestamp || Number.isNaN(new Date(asset.timestamp).getTime())) return latestTimestamp;
    if (!latestTimestamp || new Date(asset.timestamp).getTime() > new Date(latestTimestamp).getTime()) return asset.timestamp;
    return latestTimestamp;
  }, null);
  const liveLabel = status === "live" && liveAssets !== null && liveAssets > 0 ? (zh ? `${liveAssets} 个实时资产` : `${liveAssets} live assets`) : null;

  return (
    <ChronoSlices className={styles.briefing}>
      <IntelligenceHero
        locale={locale}
        eyebrow={copy.heroEyebrow}
        title={copy.heroTitle}
        byline={copy.heroByline}
        status={status}
        dataAsOf={dataAsOf}
        liveLabel={liveLabel}
      />

      {subscription.unavailable ? <div className="chrono-slice" data-chrono-slice><ErrorState title={copy.accountBillingUnavailable} description={copy.accountBillingUnavailableDesc} /></div> : null}

      <div className={styles.grid}>
        <div className={styles.column}>
          <section className={styles.group} data-chrono-slice aria-labelledby="current-thesis">
            <header className={styles.sectionHeader}>
              <h2 id="current-thesis">{copy.sectionThesis}</h2>
              <Link href={withLocale(locale, "/research")}>{zh ? "研究任务" : "Research runs"}<ArrowUpRight size={14} aria-hidden /></Link>
            </header>
            <TerminalPanel>
              {latest ? <Markdown content={latest.content_markdown} /> : <EmptyState title={copy.noBrief} description={copy.noBriefDesc} />}
            </TerminalPanel>
          </section>
          <section className={styles.group} data-chrono-slice aria-labelledby="research-trail">
            <header className={styles.sectionHeader}>
              <h2 id="research-trail">{copy.sectionTrail}</h2>
              <Link href={withLocale(locale, "/reports")}>{zh ? "全部报告" : "All reports"}<ArrowUpRight size={14} aria-hidden /></Link>
            </header>
            <TerminalPanel>
              {recentReports.length === 0 ? <p className="text-sm text-muted">{copy.evidenceEmpty}</p> :
                <ul className="divide-y divide-border">
                  {recentReports.map((report) => (<li key={report.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="break-words text-sm font-medium text-text-pg">{report.title}</div>
                      <div className="mt-0.5 text-xs text-muted-2">{report.report_type}</div>
                    </div>
                    <time dateTime={report.created_at} className="shrink-0 text-xs tabular-nums text-muted-2">{fmtDate(report.created_at, locale)}</time>
                  </li>))}
                </ul>}
            </TerminalPanel>
          </section>
        </div>

        <div className={styles.column}>
          <PortfolioNav locale={locale} />
          <section className={styles.group} data-chrono-slice aria-labelledby="market-pulse">
            <header className={styles.sectionHeader}><h2 id="market-pulse">{copy.sectionPulse}</h2></header>
            <GlobalMarketTerminal locale={locale} />
          </section>
        </div>
      </div>

      <section className={styles.group} data-chrono-slice aria-labelledby="market-watch">
        <header className={styles.sectionHeader}><h2 id="market-watch">{zh ? "实时市场观察" : "Live market watch"}</h2></header>
        <HyperliquidMarketPanel locale={locale} />
      </section>

      <section className={styles.group} data-chrono-slice aria-labelledby="today-decisions">
        <header className={styles.sectionHeader}><h2 id="today-decisions">{copy.sectionToday}</h2></header>
        <TodayActivity locale={locale} />
      </section>

      <div className="chrono-slice" data-chrono-slice>
        <Link href={withLocale(locale, "/onboarding/assets")} className={styles.setup}>
          <div>
            <div className="text-[0.66rem] font-semibold uppercase tracking-[0.16em] text-muted">{zh ? "首次设置" : "First-time setup"}</div>
            <div className="mt-1 text-sm font-medium">{zh ? "连接数据源、配置通知与阅读偏好" : "Connect data sources, notifications, and reading preferences"}</div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-2" aria-hidden />
        </Link>
      </div>
    </ChronoSlices>
  );
}
