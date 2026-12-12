import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Terminal } from "lucide-react";
import { GatewayConsole } from "@/components/gateway-console";
import styles from "./gateway.module.css";
import { getGatewayDashboard, getGatewayKeys, getGatewayRequests, getGatewayUsage } from "@/lib/api";
import { isLocale, withLocale, type Locale } from "@/i18n/routing";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale = isLocale(params.locale) ? params.locale : "en";
  return {
    title: "PureGamma AI API Gateway",
    description: locale === "zh" ? "OpenAI 兼容 API 密钥、用量与请求记录。" : "OpenAI-compatible API keys, usage, and request history."
  };
}

export default async function GatewayPage({ params }: { params: { locale: Locale } }) {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [dashboard, keys, requests, usage] = await Promise.all([
    getGatewayDashboard(params.locale),
    getGatewayKeys(params.locale),
    getGatewayRequests(params.locale),
    getGatewayUsage(params.locale, { start: weekAgo.toISOString().slice(0, 19) + "+00:00", end: now.toISOString().slice(0, 19) + "+00:00", granularity: "day" })
  ]);
  const zh = params.locale === "zh";
  return (
    <div className="space-y-5">
      <header className={styles.intro}>
        <div className={styles.copy}>
          <span className={styles.label}><Terminal size={17} aria-hidden />{zh ? "开发者控制台" : "Developer console"}</span>
          <h1>AI API Gateway</h1>
          <p>{zh ? "管理 OpenAI 兼容 API 的密钥，充值美元余额，查看每笔调用的用量与费用。" : "Manage OpenAI-compatible keys, top up your USD balance, and review usage and costs for each request."}</p>
        </div>
        <Link className={styles.guide} href={withLocale(params.locale, "/api")}>
          {zh ? "打开 API 文档" : "Open API docs"} <ArrowRight size={16} aria-hidden />
        </Link>
      </header>
      <GatewayConsole locale={params.locale} dashboard={dashboard} initialKeys={keys.keys} keyLimit={keys.limit} keysUnavailable={keys.unavailable} initialRequests={requests.requests} requestsUnavailable={requests.unavailable} initialUsage={usage} />
    </div>
  );
}
