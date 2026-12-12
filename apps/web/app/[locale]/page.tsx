import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Code2, FlaskConical, Layers3, MessageSquare, Radio } from "lucide-react";
import { LandingFooterRotator } from "@/components/landing-footer-rotator";
import { ModelUpgradePreview } from "@/components/model-upgrade";
import { TradingArchitecture } from "@/components/trading-architecture";
import { getGatewayCatalog } from "@/lib/api";
import { flashAvailability } from "@/lib/model-catalog";
import { localizedMetadata } from "@/lib/metadata";
import { getMessageNamespace } from "@/lib/translations";
import { isLocale, type Locale, withLocale } from "@/i18n/routing";
import styles from "./landing.module.css";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale = isLocale(params.locale) ? params.locale : "en";
  return localizedMetadata(locale, "landing");
}

export default async function LandingPage({ params }: { params: { locale: Locale } }) {
  const locale = params.locale;
  const copy = getMessageNamespace(locale, "landing");
  const desk = copy.workspace;
  const titlePhrases = copy.hero.headline.split("\n");
  const modelCopy = getMessageNamespace(locale, "model-upgrade");
  const catalog = await getGatewayCatalog(locale);
  const { state } = flashAvailability(catalog);
  const modelStates = {
    available: modelCopy.stateLive,
    pending: modelCopy.statePending,
    unavailable: modelCopy.stateUnavailable,
    unknown: modelCopy.stateUnverified,
  };
  const catalogState = catalog && !catalog.gateway_enabled ? modelCopy.stateGatewayOff : modelStates[state];
  const chat = withLocale(locale, "/chat");
  const destinations = [
    { href: "/research", title: desk.runTitle, detail: desk.runDetail, Icon: FlaskConical },
    { href: "/reports", title: desk.briefTitle, detail: desk.briefDetail, Icon: BookOpen },
    { href: "/options", title: desk.optionsTitle, detail: desk.optionsDetail, Icon: Layers3 },
  ];

  return (
    <div className={styles.landing} lang={locale}>
      <section className={styles.cover} aria-labelledby="landing-title">
        <div className={styles.coverContent}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}><span aria-hidden />{copy.hero.eyebrow}</p>
            <h1 id="landing-title" aria-label={titlePhrases.join("")}>
              {titlePhrases.length === 1 ? copy.hero.headline : titlePhrases.map((phrase) => (
                <span key={phrase} className={styles.titlePhrase}>{phrase}</span>
              ))}
            </h1>
            <p className={styles.summary}>{copy.hero.subheadline}</p>
            <div className={styles.actions}>
              <Link className={styles.primary} href={chat}>{copy.hero.primaryCta}<ArrowRight aria-hidden size={17} /></Link>
              <Link className={styles.secondary} href={withLocale(locale, "/api")}><Code2 aria-hidden size={17} />{desk.quickstart}</Link>
            </div>
          </div>

          <div className={styles.promptPanel}>
            <span className={styles.promptIcon} aria-hidden><MessageSquare size={21} /></span>
            <h2>{desk.promptTitle}</h2>
            <p>{desk.promptHint}</p>
            <ul className={styles.prompts}>
              {desk.prompts.map(({ topic, question }) => (
                <li key={topic}>
                  <Link href={{ pathname: chat, query: { prompt: question } }} prefetch={false}>
                    <span><strong>{topic}</strong><span>{question}</span></span>
                    <ArrowUpRight aria-hidden size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={styles.release} data-testid="model-announcement" data-model-availability={state}>
          <Radio aria-hidden size={16} />
          <span>{state === "available" ? modelCopy.announcement : `${modelCopy.modelName} · ${catalogState}`}</span>
          <a href="#developer-api">{desk.modelDetail}<ArrowRight aria-hidden size={13} /></a>
        </div>
      </section>

      <section className={styles.workspace} aria-labelledby="research-desk-title">
        <h2 id="research-desk-title">{desk.researchTitle}</h2>
        <div className={styles.destinations}>
          {destinations.map(({ href, title, detail, Icon }) => (
            <Link key={href} href={withLocale(locale, href)} className={styles.destination}>
              <Icon className={styles.destinationIcon} aria-hidden size={21} />
              <h3>{title}<ArrowUpRight aria-hidden size={16} /></h3>
              <p>{detail}</p>
            </Link>
          ))}
        </div>
      </section>

      <section id="developer-api" className={styles.developer} aria-labelledby="developer-api-title">
        <div className={styles.sectionHeader}>
          <h2 id="developer-api-title">{desk.gatewayTitle}</h2>
          <Link href={withLocale(locale, "/pricing")}>{desk.price}<ArrowUpRight aria-hidden size={16} /></Link>
        </div>
        <ModelUpgradePreview locale={locale} catalog={catalog} />
      </section>

      <TradingArchitecture locale={locale} />
      {state === "available" && <LandingFooterRotator slides={copy.footerSlides} />}
    </div>
  );
}
