import type { Locale } from "@/i18n/routing";
import { CheckoutResult } from "../checkout-result";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return { title: params.locale === "zh" ? "正在确认付款 | PureGamma AI" : "Payment pending confirmation | PureGamma AI" };
}

export default function BillingSuccessPage({ params }: { params: { locale: Locale } }) {
  return <CheckoutResult locale={params.locale} cancelled={false} />;
}
