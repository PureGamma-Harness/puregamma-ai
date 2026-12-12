import { stripLocale } from "@/i18n/routing";

const gatewaySections = new Set(["#wallet", "#keys", "#usage"]);

/** Restore supported section links after a signed-out visitor passes through login. */
export function accountReturnPath(): string | null {
  if (typeof window === "undefined") return null;
  const { search, origin, hash } = window.location;
  const requested = new URLSearchParams(search).get("returnTo");
  if (!requested?.startsWith("/") || requested.startsWith("//") || requested.startsWith("/\\")) return null;

  const target = new URL(requested, origin);
  if (target.origin !== origin || target.pathname.startsWith("//")) return null;

  // Browsers keep the fragment locally during a middleware redirect.
  const page = stripLocale(target.pathname);
  const knownSection = (page === "/gateway" && gatewaySections.has(hash)) ||
    (page === "/account" && hash === "#imessage-bind");
  if (!target.hash && knownSection) {
    target.hash = hash;
  }
  return target.pathname + target.search + target.hash;
}
