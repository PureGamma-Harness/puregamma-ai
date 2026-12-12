import type { Locale } from "@/i18n/routing";
import { CheckoutResult } from "../checkout-result";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return { title: params.locale === "zh" ? "已退出结账 | PureGamma AI" : "Checkout cancelled | PureGamma AI" };
}

export default function BillingCancelPage({ params }: { params: { locale: Locale } }) {
  return <CheckoutResult locale={params.locale} cancelled />;
}
