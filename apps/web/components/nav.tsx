"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Bot, BrainCircuit, BriefcaseBusiness, Chrome, Code2, CreditCard, FlaskConical, Gauge, HeartHandshake, LayoutDashboard, LifeBuoy, Menu, MessageCircle, Network, Newspaper, Smartphone, UserRound, X, type LucideIcon } from "lucide-react";
import { AppearanceControls } from "@/components/appearance-controls";
import { BrandLockup } from "@/components/brand-lockup";
import { PlanBadge, Badge } from "@/components/puregamma";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/i18n/routing";
import { stripLocale, withLocale } from "@/i18n/routing";
import { t } from "@/lib/translations";
import type { TranslationKey } from "@/lib/translations";
import { getMe, AUTH_EXPIRED_EVENT } from "@/lib/api";
import { formatClockTime, formatUtcTime, useClockNow } from "@/lib/chrono";
import { publishUserState, USER_STATE_EVENT, type SessionUserState } from "@/lib/user-state";
import { applySurfaceTier, surfaceTierForPath } from "@/lib/visual-style";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { Chronosphere } from "@/components/chrono/chronosphere";
import { PluginRuntime } from "@/plugins/core/runtime";
import { usePluginNavItems } from "@/plugins/core/services/navigation";
import { Button } from "@/components/ui";
import styles from "./navigation.module.css";

type NavItem = {
  href: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
};

type NavGroup = {
  labelKey: TranslationKey;
  items: NavItem[];
};

type StoredUser = SessionUserState;

const accountEntryPaths = new Set(["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"]);
const publicPaths = new Set(["/", "/pricing", "/api", ...accountEntryPaths]);
const relayUrl = "https://new.puregamma.ai/omniroute";

const groups: NavGroup[] = [
  {
    labelKey: "common.nav.groups.research",
    items: [
      { href: "/dashboard", labelKey: "common.nav.dashboard", icon: LayoutDashboard },
      { href: "/news", labelKey: "common.nav.news", icon: Newspaper },
      { href: "/chat", labelKey: "common.nav.chat", icon: Bot },
      { href: "/research", labelKey: "common.nav.research", icon: FlaskConical },
      { href: "/reports", labelKey: "common.nav.reports", icon: BookOpen },
      { href: "/options", labelKey: "common.nav.options", icon: Gauge },
      { href: "/backtest", labelKey: "common.nav.backtest", icon: FlaskConical }
    ]
  },
  {
    labelKey: "common.nav.groups.portfolio",
    items: [
      { href: "/portfolio", labelKey: "common.nav.nav", icon: BriefcaseBusiness },
      { href: "/secretary", labelKey: "common.nav.secretary", icon: HeartHandshake },
      { href: "/api", labelKey: "common.nav.apiDocs", icon: Code2 },
      { href: "/docs", labelKey: "common.nav.docs", icon: LifeBuoy }
    ]
  },
  {
    labelKey: "common.nav.groups.company",
    items: [
      { href: "/billing", labelKey: "common.nav.billing", icon: CreditCard },
      { href: "/gateway", labelKey: "common.nav.gateway", icon: Network },
      { href: "/memory", labelKey: "common.nav.memory", icon: BrainCircuit },
      { href: "/mobile-access", labelKey: "common.nav.mobileAccess", icon: Smartphone },
      { href: "/account", labelKey: "common.nav.account", icon: UserRound }
    ]
  }
];

function AuthExpiredRedirector({ locale }: { locale: Locale }) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const handler = () => {
      const returnTo = pathname + window.location.search + window.location.hash;
      router.replace(withLocale(locale, `/login?returnTo=${encodeURIComponent(returnTo)}`));
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handler);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handler);
  }, [locale, pathname, router]);
  return null;
}

/**
 * Nav items registered by Cordis plugins (currently the LIVE trading
 * console). Disabled items are honest placeholders — a plugin may advertise
 * a surface the server has not enabled, and that must read as "not enabled",
 * never as a fake working entry.
 */
function PluginNavSection({ locale, onNavigate }: { locale: Locale; onNavigate?: () => void }) {
  const items = usePluginNavItems();
  const pathname = usePathname();
  if (!items.length) return null;
  const activePathname = stripLocale(pathname);
  return (
    <div>
      <div className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-text-pg-dim">{t(locale, "common.nav.groups.trading")}</div>
      <div className="space-y-1">
        {items.map((item) => {
          const label = item.labelKey ? t(locale, item.labelKey) : item.label;
          const active = activePathname.startsWith(item.href);
          if (item.disabled) {
            return (
              <span key={item.href} aria-disabled="true" title={label} className="flex cursor-not-allowed items-center gap-2 border border-transparent px-3 py-2 text-sm text-text-pg-dim opacity-70">
                {label}
              </span>
            );
          }
          return (
            <Link key={item.href} href={withLocale(locale, item.href)} onClick={onNavigate} aria-current={active ? "page" : undefined} className={`nav-item ${active ? "nav-active" : ""}`}>
              {label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function AppShell({ children, locale }: { children: ReactNode; locale: Locale }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();
  const publicNavigation = publicPaths.has(stripLocale(pathname || "/"));
  // The root <html> element is shared across locales; keep its lang accurate
  // for SEO and assistive technology.
  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, locale]);
  // Route-derived surface tier for the glass visual system: financial/security
  // pages get higher-opacity panels, Ocean pages skip the extra blur. The
  // attribute lives on <html> so CSS tokens can scope it; remove it when the
  // shell unmounts (non-locale pages have no shell).
  useEffect(() => {
    applySurfaceTier(surfaceTierForPath(pathname || "/"));
    return () => applySurfaceTier(null);
  }, [pathname]);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  return (
    <LocaleProvider locale={locale}>
      <PluginRuntime>
        <div className={`relative min-h-screen ${styles.shell}`}>
          <Chronosphere />
          <AuthExpiredRedirector locale={locale} />
          {!publicNavigation && <SidebarNav locale={locale} />}
          <div className={publicNavigation ? undefined : styles.workspace}>
            <TopStatusBar locale={locale} publicNavigation={publicNavigation} menuOpen={mobileNavOpen} onMenuClick={() => setMobileNavOpen(true)} />
            <MobileNavDrawer locale={locale} open={mobileNavOpen} onClose={closeMobileNav} publicNavigation={publicNavigation} />
            <main className={publicNavigation ? styles.landingMain : "mx-auto max-w-[1440px] px-4 py-5 md:px-6"}>
              {children}
            </main>
          </div>
        </div>
      </PluginRuntime>
    </LocaleProvider>
  );
}

export function MobileNavDrawer({ locale, open, onClose, publicNavigation = false }: { locale: Locale; open: boolean; onClose: () => void; publicNavigation?: boolean }) {
  const pathname = usePathname();
  const activePathname = stripLocale(pathname);
  const panelRef = useRef<HTMLDivElement | null>(null);
  // Focus moves in, Tab stays in, Escape closes, focus returns to the menu
  // button. While closed the panel is `invisible` and `inert`: it was only
  // translated by its own width, so with `left-3` a 12px strip and its shadow
  // stayed on screen, its links stayed in the Tab order, and assistive tech
  // was told a modal dialog was open on every page.
  // `inert` must be cleared before focus moves in (effects run in order).
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !open;
  }, [open]);
  useDialogFocus(open, panelRef, onClose);
  return (
    <>
      {open ? <div className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-sm ${publicNavigation ? "" : "lg:hidden"}`} onClick={onClose} aria-hidden /> : null}
      <div
        ref={panelRef}
        id="mobile-primary-nav"
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-hidden={open ? undefined : true}
        aria-label={locale === "zh" ? "主导航" : "Primary navigation"}
        data-state={open ? "open" : "closed"}
        className={`fixed inset-y-3 left-3 z-50 flex w-80 max-w-[85vw] transform flex-col rounded-2xl border border-border-pg bg-bg-app p-5 shadow-2xl duration-200 motion-reduce:transition-none ${styles.drawer} ${publicNavigation ? "" : "lg:hidden"} ${open ? "visible translate-x-0 transition-transform" : "invisible -translate-x-[calc(100%+1.5rem)] transition-[transform,visibility]"}`}
      >
        <div className="flex items-center justify-between gap-2">
          <Link href={withLocale(locale, "/")} onClick={onClose} className="flex min-w-0 items-center text-text-pg">
            <BrandLockup size="compact" />
          </Link>
          <Button iconOnly variant="secondary" type="button" onClick={onClose} aria-label={locale === "zh" ? "关闭导航" : "Close navigation"} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"><X className="h-4 w-4" /></Button>
        </div>
        <nav className="mt-6 flex-1 space-y-7 overflow-y-auto" aria-label={locale === "zh" ? "主导航" : "Primary navigation"}>
          {groups.map((group) => (
            <div key={group.labelKey}>
              <div className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-text-pg-dim">{t(locale, group.labelKey)}</div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === "/" ? activePathname === "/" : activePathname.startsWith(item.href);
                  return (
                    <Link key={item.href} href={withLocale(locale, item.href)} onClick={onClose} aria-current={active ? "page" : undefined} className={`nav-item ${active ? "nav-active" : ""}`}>
                      <Icon className="nav-icon" aria-hidden />
                      {t(locale, item.labelKey)}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="space-y-1">
            <a href={relayUrl} className="nav-item"><Network className="nav-icon" aria-hidden />OmniRoute</a>
            <Link href={withLocale(locale, "/pricing")} onClick={onClose} className="nav-item">
              <CreditCard className="nav-icon" aria-hidden />{locale === "zh" ? "定价" : "Pricing"}
            </Link>
          </div>
          <PluginNavSection locale={locale} onNavigate={onClose} />
        </nav>
        <Link href={withLocale(locale, "/account#imessage-bind")} onClick={onClose} className="flex items-center gap-2 border border-border-pg bg-bg-panel-muted px-3 py-2 text-sm text-text-pg-muted hover:border-border-pg-strong hover:text-text-pg rounded-lg">
          <MessageCircle className="h-4 w-4" aria-hidden />
          {locale === "zh" ? "绑定 iMessage" : "Bind iMessage"}
        </Link>
        <div className={styles.drawerSettings} data-testid="nav-secondary-controls">
          <LanguageSwitcher compact />
          <AppearanceControls locale={locale} showFontScale={publicNavigation} />
        </div>
      </div>
    </>
  );
}

export function SidebarNav({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const activePathname = stripLocale(pathname);
  return (
    <aside className={`shell-rail hidden flex-col lg:flex ${styles.rail}`}>
      <div className={styles.railHeader}>
        <Link href={withLocale(locale, "/")} className="flex items-center text-text-pg"><BrandLockup /></Link>
        <span>{locale === "zh" ? "研究工作台" : "Analysis workspace"}</span>
      </div>
      <nav className="shell-nav flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label={locale === "zh" ? "主导航" : "Primary navigation"}>
        {groups.map((group) => (
          <div key={group.labelKey}>
            <div className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-text-pg-dim">{t(locale, group.labelKey)}</div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/" ? activePathname === "/" : activePathname.startsWith(item.href);
                return (
                  <Link key={item.href} href={withLocale(locale, item.href)} aria-current={active ? "page" : undefined} className={`nav-item ${active ? "nav-active" : ""}`}>
                    <Icon className="nav-icon" aria-hidden />
                    {t(locale, item.labelKey)}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
        <a href={relayUrl} className="nav-item"><Network className="nav-icon" aria-hidden />OmniRoute</a>
        <PluginNavSection locale={locale} />
      </nav>
      <div className={styles.railFooter}>
        <Link href={withLocale(locale, "/account#imessage-bind")} className={styles.bindLink}>
          <MessageCircle className="h-4 w-4" aria-hidden />
          {locale === "zh" ? "绑定 iMessage" : "Bind iMessage"}
        </Link>
        <div className={styles.railSettings}>
          <LanguageSwitcher compact />
          <AppearanceControls locale={locale} />
        </div>
      </div>
    </aside>
  );
}

export function TopStatusBar({ locale, onMenuClick, menuOpen = false, publicNavigation = false }: { locale: Locale; onMenuClick: () => void; menuOpen?: boolean; publicNavigation?: boolean }) {
  const [storedUser, setStoredUser] = useState<StoredUser | null>(null);
  const pathname = usePathname();
  const activePath = stripLocale(pathname || "/");
  const dashboardRoute = activePath === "/dashboard";
  const showAccountLinks = !storedUser && !accountEntryPaths.has(activePath);
  const activeNavItem = groups.flatMap((group) => group.items).find((item) => activePath === item.href || activePath.startsWith(`${item.href}/`));
  const activeLabel = activeNavItem ? t(locale, activeNavItem.labelKey) : activePath === "/" ? (locale === "zh" ? "概览" : "Overview") : (locale === "zh" ? "工作台" : "Workspace");
  const refreshUser = useCallback(async () => {
    const result = await getMe();
    setStoredUser(result.user);
    publishUserState(result.user, true);
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => refreshUser().catch((error: unknown) => {
      // Only drop the session UI on a definitive 401; transient errors (429, network)
      // must not flip the top bar to "signed out".
      const status = (error as { status?: number } | null)?.status;
      if (active && status === 401) setStoredUser(null);
    });
    const handleUserState = (event: Event) => {
      const detail = (event as CustomEvent<SessionUserState>).detail;
      if (detail && active) setStoredUser((current) => ({ ...(current || {}), ...detail }));
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    window.addEventListener(USER_STATE_EVENT, handleUserState);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", handleVisibility);
    const refreshTimer = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener(USER_STATE_EVENT, handleUserState);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshUser]);
  return (
    <header className={`shell-chrome ${styles.bar}`}>
      <div className={styles.barInner}>
        <Button iconOnly variant="secondary" type="button" onClick={onMenuClick} aria-label={locale === "zh" ? "打开导航" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-primary-nav" aria-haspopup="dialog" className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${publicNavigation ? "" : "lg:hidden"}`} data-testid="nav-menu-button"><Menu className="h-4 w-4" /></Button>
        <Link
          href={withLocale(locale, "/")}
          className={`flex shrink-0 items-center whitespace-nowrap text-text-pg ${publicNavigation ? "" : "lg:hidden"}`}
          data-testid="nav-brand"
        >
          <BrandLockup size="small" />
          <span className="sr-only">{locale === "zh" ? "，返回首页" : ", back to home"}</span>
        </Link>
        {publicNavigation ? (
          <nav className={styles.publicLinks} aria-label={locale === "zh" ? "产品导航" : "Product navigation"}>
            <Link href={withLocale(locale, "/dashboard")}>{locale === "zh" ? "研究工作台" : "Workspace"}</Link>
            <a href={relayUrl}>OmniRoute</a>
            <Link href={withLocale(locale, "/api")} aria-current={activePath === "/api" ? "page" : undefined}>{locale === "zh" ? "API 文档" : "API docs"}</Link>
            <Link href={withLocale(locale, "/pricing")} aria-current={activePath === "/pricing" ? "page" : undefined}>{locale === "zh" ? "定价" : "Pricing"}</Link>
          </nav>
        ) : (
          <div className="hidden items-center gap-2 text-sm lg:flex">
            <span className="text-text-pg-muted">{locale === "zh" ? "工作台" : "Workspace"}</span>
            <span className={styles.crumbDivider} aria-hidden>/</span>
            <span className="font-medium text-text-pg">{activeLabel}</span>
          </div>
        )}
        <div className="ml-auto hidden items-center gap-2 text-xs md:flex">
          {publicNavigation && <><LanguageSwitcher compact /><AppearanceControls locale={locale} showFontScale={false} /></>}
          {!publicNavigation && !dashboardRoute && <TopClock locale={locale} />}
          {storedUser ? <PlanBadge plan={storedUser.plan || "Free"} tier={storedUser.membership_tier} locale={locale} /> : null}
          {storedUser ? <span className="hidden xl:inline-flex"><Badge tone="neutral">{`${storedUser.credit_balance ?? 0} credits`}</Badge></span> : null}
          {storedUser ? (
            <Link href={withLocale(locale, "/account")} className="ml-2 flex items-center gap-2 border border-border-pg bg-bg-panel-muted px-2 py-1 hover:border-border-pg-strong rounded-lg">
              {storedUser.avatar_url ? <span aria-hidden className="h-5 w-5 rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${storedUser.avatar_url})` }} /> : null}
              {storedUser.auth_provider === "google" ? <Chrome className="h-3.5 w-3.5" aria-label="Google" /> : null}
              <span className="max-w-[140px] truncate">{storedUser.name || storedUser.email}</span>
            </Link>
          ) : showAccountLinks ? (
            <>
              <Link href={withLocale(locale, "/signup")} className={styles.signup}>{t(locale, "common.nav.signup")}</Link>
              <Link href={withLocale(locale, "/login")} className={styles.signin}>{t(locale, "common.nav.signin")}</Link>
            </>
          ) : null}
        </div>
        {showAccountLinks && (
          <div className={styles.mobileActions}>
            <Link href={withLocale(locale, "/login")} className={styles.signin}>{t(locale, "common.nav.signin")}</Link>
            <Link href={withLocale(locale, "/signup")} className={styles.signup}>{t(locale, "common.nav.signup")}</Link>
          </div>
        )}
      </div>
    </header>
  );
}

function TopClock({ locale }: { locale: Locale }) {
  const now = useClockNow(1000);
  return (
    <span className="hidden items-center gap-2 whitespace-nowrap font-mono text-[0.68rem] tabular-nums text-text-pg-muted xl:inline-flex">
      <span aria-hidden className="status-dot status-dot-live" />
      {formatClockTime(now, locale === "zh" ? "zh-CN" : "en-US")}
      <span className="text-text-pg-dim">· UTC {formatUtcTime(now)}</span>
    </span>
  );
}
