import type { ReactNode } from "react";
import { MessagesSquare } from "lucide-react";
import { HarnessSessionsLink } from "@/components/harness-sessions-link";
import type { Locale } from "@/i18n/routing";
import styles from "@/components/agent-chat.module.css";

export default function ChatLayout({ children, params }: { children: ReactNode; params: { locale: Locale } }) {
  return (
    <div className={`mx-auto w-full max-w-[1180px] ${styles.workspace}`}>
      <header className={styles.heading}>
        <MessagesSquare aria-hidden size={20} />
        <h1>{params.locale === "zh" ? "与 Agent 共同推理。" : "Reason with your Agent."}</h1>
        <HarnessSessionsLink locale={params.locale} />
      </header>
      {children}
    </div>
  );
}
