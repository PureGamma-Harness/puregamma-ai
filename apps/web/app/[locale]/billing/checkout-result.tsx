import Link from "next/link";
import { ArrowRight, Clock3, CircleX } from "lucide-react";
import { withLocale, type Locale } from "@/i18n/routing";
import styles from "../pricing/plans.module.css";

export function CheckoutResult({ locale, cancelled }: { locale: Locale; cancelled: boolean }) {
  const zh = locale === "zh";
  const Icon = cancelled ? CircleX : Clock3;
  const title = cancelled
    ? (zh ? "已退出结账" : "Checkout cancelled")
    : (zh ? "正在确认付款" : "Payment pending confirmation");
  const detail = cancelled
    ? (zh ? "你已退出本次结账，现有会员套餐和 Credits 保持不变。" : "You left checkout. Your existing plan and credits are unchanged.")
    : (zh ? "收到 Stripe 的付款确认后，套餐和 Credits 将自动更新。API 充值请在预付钱包中查看到账记录。" : "Your plan and credits update after Stripe confirms payment. For API top-ups, check your prepaid wallet for the deposit.");

  return (
    <div className={`${styles.page} ${styles.receipt}`}>
      <section className={styles.hero}>
        <div>
          <div className={styles.label}><Icon size={18} aria-hidden />Stripe Checkout</div>
          <h1>{title}</h1>
          <p>{detail}</p>
        </div>
        <div className={styles.actions}>
          <Link href={withLocale(locale, "/billing")}>{zh ? "返回订阅页" : "Back to billing"}<ArrowRight size={16} aria-hidden /></Link>
          <Link href={withLocale(locale, "/gateway")}>{zh ? "查看 API 钱包" : "View API wallet"}</Link>
        </div>
      </section>
    </div>
  );
}
