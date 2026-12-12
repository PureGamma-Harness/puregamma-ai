import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Layers3 } from "lucide-react";
import { localizedMetadata } from "@/lib/metadata";
import { isLocale, type Locale, withLocale } from "@/i18n/routing";
import { PlanGrid } from "./plan-grid";
import styles from "./plans.module.css";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale = isLocale(params.locale) ? params.locale : "en";
  const base = localizedMetadata(locale, "landing", "/pricing");
  const title = locale === "zh" ? "研究套餐与定价 | PureGamma AI" : "Research plans and pricing | PureGamma AI";
  const description = locale === "zh"
    ? "比较会员套餐的月费、Credits、Agent 运行次数和数据源。"
    : "Compare monthly fees, research credits, Agent limits and data sources.";
  return { ...base, title, description, openGraph: { ...base.openGraph, title, description } };
}

export default function PricingPage({ params }: { params: { locale: Locale } }) {
  const zh = params.locale === "zh";
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <div className={styles.label}><Layers3 size={18} aria-hidden />PureGamma AI</div>
          <h1>{zh ? "研究套餐与定价" : "Research plans and pricing"}</h1>
          <p>{zh ? "按月比较研究额度、Agent 运行次数和可用数据源。开发者 API 使用独立的美元预付余额。" : "Compare monthly research credits, daily Agent runs and data access. Developer API calls use a separate prepaid USD balance."}</p>
        </div>
        <Link href={withLocale(params.locale, "/api")}>{zh ? "查看 API 价格" : "See API rates"}<ArrowUpRight size={16} aria-hidden /></Link>
      </header>
      <PlanGrid locale={params.locale} />
      <p className={styles.note}>{zh ? "会员套餐和研究额度均不构成投资收益承诺。" : "Research plans and credits carry no guarantee of investment returns."}</p>
    </div>
  );
}
