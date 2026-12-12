"use client";

import styles from "@/app/[locale]/dashboard/dashboard.module.css";
import { CommandSurface } from "@/components/terminal/command-surface";
import { MarketPresence } from "@/components/terminal/market-presence";
import type { MarketStatus } from "@/lib/chrono";
import type { Locale } from "@/i18n/routing";

/** Dashboard heading and command entry, with the feed status and timestamp below. */
export function IntelligenceHero({ locale, eyebrow, title, byline, status, dataAsOf, liveLabel }: {
  locale: Locale;
  eyebrow: string;
  title: string;
  byline: string;
  status?: MarketStatus;
  dataAsOf?: string | null;
  liveLabel?: string | null;
}) {
  return (
    <section className={styles.hero} aria-labelledby="briefing-title" lang={locale}>
      <div className={styles.heroGrid}>
        <div>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1 id="briefing-title">{title}</h1>
          <p className={styles.byline}>{byline}</p>
        </div>
        <div className={styles.command}><CommandSurface locale={locale} /></div>
      </div>
      <div className={styles.status}>
        <MarketPresence locale={locale} status={status} dataAsOf={dataAsOf} liveLabel={liveLabel} />
      </div>
    </section>
  );
}
