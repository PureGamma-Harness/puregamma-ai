"use client";

import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  Search,
  Copy,
  ExternalLink,
  KeyRound,
  Layers3,
  LockKeyhole,
  ServerCog,
  SlidersHorizontal,
  Terminal,
  WalletCards,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import styles from "./api-docs-embed.module.css";
import { getGatewayCatalog, type GatewayCatalog, type GatewayCatalogModel, type GatewayCatalogPrice } from "@/lib/api";
import { useGatewayBaseUrl } from "@/lib/gateway-base-url";
import { catalogAvailabilityLabel, catalogProviderLabel } from "@/lib/model-catalog";
import { getMessageNamespace } from "@/lib/translations";
import { withLocale } from "@/i18n/routing";

const docsBaseUrl = (process.env.NEXT_PUBLIC_DOCS_URL || "https://puregamma-ai.gitbook.io/puregamma-ai").replace(/\/+$/, "");

const modelNarratives = {
  "deepseek-flash": {
    en: {
      title: "DeepSeek V4.1 Flash",
      badge: "Default",
      summary: "Low-latency chat, batch workloads, and value-oriented production paths.",
      detail: "DeepSeek's current Flash generation, released 10 September 2026. It supersedes the previous V4 Flash build on quality while costing less, and it is the default route for PureGamma chat, agent, report and research workloads. Thinking mode is available but disabled by default on these paths.",
      bestFor: "Fast chat · batch jobs · cost-sensitive workloads",
    },
    zh: {
      title: "DeepSeek V4.1 Flash",
      badge: "默认",
      summary: "低延迟对话、批量任务和性价比优先场景。",
      detail: "DeepSeek 于 2026 年 9 月 10 日发布的当前 Flash 代模型，能力超过上一代 V4 Flash 且价格更低，是 PureGamma 对话、Agent、报告与研究任务的默认路由。支持思考模式，但上述路径默认关闭。",
      bestFor: "快速对话 · 批量任务 · 成本敏感工作负载",
    },
  },
  "deepseek-v4-flash": {
    en: {
      title: "DeepSeek V4.1 Flash (legacy id)",
      badge: "Compatibility alias",
      summary: "Retained so existing integrations keep working without a code change.",
      detail: "DeepSeek retired the deepseek-v4-flash model and routes this id to DeepSeek V4.1 Flash. Requests and billing are identical to deepseek-flash; new integrations should use deepseek-flash.",
      bestFor: "Existing integrations · migration window",
    },
    zh: {
      title: "DeepSeek V4.1 Flash（旧 ID）",
      badge: "兼容别名",
      summary: "保留旧 ID，已有集成无需改代码即可继续调用。",
      detail: "DeepSeek 已下线 deepseek-v4-flash 模型，该 ID 会被路由到 DeepSeek V4.1 Flash。请求行为与计费同 deepseek-flash 完全一致；新接入请直接使用 deepseek-flash。",
      bestFor: "已有集成 · 迁移过渡期",
    },
  },
  "deepseek-v4-pro": {
    en: {
      title: "DeepSeek V4 Pro",
      badge: "Legacy reference",
      summary: "Retained for migration reference. Check the live catalog before using this ID.",
      detail: "Use deepseek-flash for new work. Current availability and billing for this legacy ID depend on the upstream provider and the live Gateway catalog.",
      bestFor: "Migration reference only",
    },
    zh: {
      title: "DeepSeek V4 Pro",
      badge: "旧模型参考",
      summary: "保留供迁移参考；使用前请查看实时模型目录。",
      detail: "新任务请使用 deepseek-flash。此旧 ID 的可用性和计费以当前上游服务与 Gateway 实时目录为准。",
      bestFor: "仅作迁移参考",
    },
  },
  "kimi-k3-max": {
    en: {
      title: "Kimi K3 Max",
      badge: "Long context",
      summary: "Long documents and multi-step tool workflows with a 1M-token context window.",
      detail: "PureGamma exposes the compatibility id kimi-k3-max and routes it to Moonshot's official kimi-k3 model. It is designed for long-horizon coding, knowledge work, and tool-driven workflows.",
      bestFor: "Long documents · agent workflows · knowledge work",
    },
    zh: {
      title: "Kimi K3 Max",
      badge: "长上下文",
      summary: "长文档、复杂工具工作流和 1M 上下文任务。",
      detail: "PureGamma 对外兼容 ID 为 kimi-k3-max，实际调用 Moonshot 官方 kimi-k3。适合长程代码、知识工作与多步骤工具工作流。",
      bestFor: "长文档 · Agent 工作流 · 知识工作",
    },
  },
  "glm-5.2": {
    en: {
      title: "GLM 5.2",
      badge: "General",
      summary: "General Chinese/English tasks and tool calling with 1M context.",
      detail: "A general-purpose option for Chinese and English production tasks, structured outputs, and tool-driven workflows. Its official SKU is China-region CNY, so billing activation requires an approved currency policy.",
      bestFor: "Chinese/English · structured output · tools",
    },
    zh: {
      title: "GLM 5.2",
      badge: "通用",
      summary: "中英文通用任务与工具调用，支持 1M 上下文。",
      detail: "适合中英文生产任务、结构化输出和工具工作流。其官方 SKU 为中国区人民币计价，因此在币种策略获批前不会作为可计费美元路由启用。",
      bestFor: "中英文 · 结构化输出 · 工具调用",
    },
  },
} as const;

type ModelId = keyof typeof modelNarratives;

const modelOrder: ModelId[] = [
  "deepseek-flash",
  "deepseek-v4-flash",
  "deepseek-v4-pro",
  "kimi-k3-max",
  "glm-5.2",
];

type Narrative = { title: string; badge: string; summary: string; detail: string; bestFor: string };

/**
 * Resolve display copy for a catalog model.
 *
 * The curated narratives above are editorial and can lag the catalog. Any model
 * the deployment starts serving must still be selectable and correctly labelled,
 * so a missing narrative falls back to the catalog's own `display_name` plus an
 * explicit "no reviewed summary" note instead of rendering blank fields.
 */
function narrativeFor(
  id: string,
  catalogModel: GatewayCatalogModel | undefined,
  zh: boolean,
  copy: ReturnType<typeof getMessageNamespace<"model-upgrade">>,
): Narrative {
  const curated = (modelNarratives as Record<string, { en: Narrative; zh: Narrative } | undefined>)[id];
  if (curated) return curated[zh ? "zh" : "en"];
  return {
    title: catalogModel?.display_name || id,
    badge: catalogModel?.provider_display_name || catalogModel?.provider || "",
    summary: copy.preview.catalogNoSummary,
    detail: copy.preview.catalogNoSummary,
    bestFor: "",
  };
}

function providerLabel(model: GatewayCatalogModel | undefined, id: string) {
  return catalogProviderLabel(model, id);
}

function availabilityLabel(
  model: GatewayCatalogModel,
  catalog: GatewayCatalog | null,
  zh: boolean,
) {
  return catalogAvailabilityLabel(model, catalog, zh);
}
const languages = [
  { id: "curl", label: "cURL" },
  { id: "python", label: "Python" },
  { id: "node", label: "Node.js" },
  { id: "env", label: ".env" },
] as const;
type CodeLanguage = typeof languages[number]["id"];

function isCallable(model: GatewayCatalogModel, catalog: GatewayCatalog | null) {
  return Boolean(catalog?.gateway_enabled) && model.availability === "available" && model.pricing?.status === "active";
}

function RatePair({ rates, currency = "USD", zh }: {
  rates?: Record<string, GatewayCatalogPrice>;
  currency?: string;
  zh: boolean;
}) {
  if (!rates?.input && !rates?.output) return <>—</>;
  const inputUnit = priceUnit(rates.input, zh);
  const outputUnit = priceUnit(rates.output, zh);
  return (
    <>
      <code>{priceAmount(rates.input, currency)}{inputUnit !== outputUnit && inputUnit} / {priceAmount(rates.output, currency)}</code>
      <small>{outputUnit}</small>
    </>
  );
}

function CopyButton({ value, label, copiedLabel }: { value: string; label: string; copiedLabel: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const zh = useLocale() === "zh";

  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 2400);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <button type="button" onClick={copy} className={styles.copy} aria-live="polite">
      {result === "copied" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      {result === "failed" ? (zh ? "请手动复制" : "Copy manually") : result === "copied" ? copiedLabel : label}
    </button>
  );
}

function CodeBlock({
  language,
  value,
  copyLabel,
  copiedLabel,
  compact = false,
}: {
  language: string;
  value: string;
  copyLabel: string;
  copiedLabel: string;
  compact?: boolean;
}) {
  return (
    <div className={styles.code}>
      <div className={styles.codeHeader}>
        <span>{language}</span>
        <CopyButton key={value} value={value} label={copyLabel} copiedLabel={copiedLabel} />
      </div>
      <pre tabIndex={0} aria-label={language} data-compact={compact}><code>{value}</code></pre>
    </div>
  );
}

function priceAmount(item: GatewayCatalogPrice | undefined, currency: string) {
  if (!item) return "—";
  const symbol = currency === "USD" ? "$" : currency === "CNY" ? "¥" : `${currency} `;
  return `${symbol}${item.amount}`;
}

function priceUnit(item: GatewayCatalogPrice | undefined, zh: boolean) {
  if (item?.unit === "per_million_tokens") return zh ? "/ 百万 tokens" : "/ 1M tokens";
  if (item?.unit === "per_unit") return zh ? "/ 单位" : "/ unit";
  return item?.unit || "";
}

function compactTokens(value: unknown) {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return "—";
  if (numeric >= 1_000_000) return `${numeric / 1_000_000}M`;
  if (numeric >= 1_000) return `${numeric / 1_000}K`;
  return String(numeric);
}

function supports(model: GatewayCatalogModel | undefined, capability: string) {
  return Boolean(model?.capabilities?.[capability]);
}

function pricingStatus(
  catalog: GatewayCatalog | null,
  model: GatewayCatalogModel | undefined,
  zh: boolean,
) {
  const pricing = model?.pricing;
  if (!catalog || catalog.unavailable) return zh ? "价格目录加载中" : "Loading price catalog";
  if (!catalog.gateway_enabled) return zh ? "网关待安全启用" : "Gateway pending activation";
  if (model?.availability === "available" && pricing?.status === "active") return zh ? "可用且价格已审核" : "Available · price approved";
  if (pricing?.status === "requires_currency_policy") return zh ? "人民币报价 · 币种策略待审核" : "CNY quote · currency policy pending";
  if (pricing?.status === "catalog_unapproved") return zh ? "官方目录报价 · 待审核" : "Official catalog quote · pending approval";
  return zh ? "模型与价格待审核" : "Model and pricing pending review";
}

function PriceCompare({
  label,
  official,
  final,
  currency,
  zh,
}: {
  label: string;
  official: GatewayCatalogPrice | undefined;
  final: GatewayCatalogPrice | undefined;
  currency: string;
  zh: boolean;
}) {
  const officialLabel = zh ? "官方价格" : "Official price";
  const finalLabel = zh ? "PureGamma 价格" : "PureGamma price";
  return (
    <div className="bg-bg-panel-muted p-3 rounded-lg">
      <div className="text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{label}</div>
      {official && final ? (
        <>
          <div className="mt-3 grid min-w-0 grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-2">
            <div className="min-w-0">
              <div className="break-words text-11 font-semibold uppercase leading-3 tracking-[0.12em] text-text-pg-dim">{officialLabel}</div>
              <div className="mt-1 font-mono text-sm text-text-pg">{priceAmount(official, currency)}</div>
            </div>
            <ArrowRight className="mb-0.5 hidden h-3.5 w-3.5 text-text-pg-dim sm:block" />
            <div className="min-w-0 text-right">
              <div className="break-words text-11 font-semibold uppercase leading-3 tracking-[0.12em] text-text-pg-dim">{finalLabel}</div>
              <div className="mt-1 font-mono text-sm font-semibold text-text-pg">{priceAmount(final, currency)}</div>
            </div>
          </div>
          <div className="mt-1 text-11 text-text-pg-muted">{priceUnit(official, zh)}</div>
        </>
      ) : <div className="mt-3 text-sm text-text-pg-dim">{zh ? "待审核" : "Pending review"}</div>}
    </div>
  );
}

/** Native product documentation and model selector for the OpenAI-compatible Gateway. */
export function ApiDocsEmbed() {
  const locale = useLocale();
  const zh = locale === "zh";
  const baseUrl = useGatewayBaseUrl();
  const modelCopy = getMessageNamespace(locale, "model-upgrade");
  const docsUrl = zh ? `${docsBaseUrl}/api-gateway` : `${docsBaseUrl}/api-gateway-en`;
  const [catalog, setCatalog] = useState<GatewayCatalog | null>(null);
  const [preferredId, setSelectedId] = useState<string>("deepseek-flash");
  const [query, setQuery] = useState("");
  const [callableOnly, setCallableOnly] = useState(false);
  const [language, setLanguage] = useState<CodeLanguage>("curl");

  useEffect(() => {
    let active = true;
    void getGatewayCatalog(locale).then((next) => {
      if (active) setCatalog(next);
    });
    return () => { active = false; };
  }, [locale]);

  const catalogModels = catalog && !catalog.unavailable ? catalog.models : [];
  const selectedCatalog = catalogModels.find((model) => model.id === preferredId)
    ?? catalogModels.find((model) => model.availability === "available")
    ?? catalogModels[0];
  const selectedId = selectedCatalog?.id ?? "";
  const orderedModels = [...catalogModels].sort((left, right) => {
    const leftRank = modelOrder.indexOf(left.id as ModelId);
    const rightRank = modelOrder.indexOf(right.id as ModelId);
    return (leftRank < 0 ? modelOrder.length : leftRank) - (rightRank < 0 ? modelOrder.length : rightRank);
  });
  const narrative = narrativeFor(selectedId, selectedCatalog, zh, modelCopy);
  const selectedName = narrative.title;
  const currency = selectedCatalog?.pricing?.currency || "USD";
  const pricingHeading = zh ? "价格明细" : "Pricing details";
  const tariffPeriod = selectedCatalog?.metadata?.pricing_period;
  const priceComparisonDescription = zh
    ? "目录报价仅供参考，不能替代可计费价格。"
    : "Catalog quotes are for reference and do not replace billable prices.";
  const official = selectedCatalog?.pricing?.official || {};
  const final = selectedCatalog?.pricing?.final || {};
  // Availability is read from the live catalog, never asserted in copy: the
  // "live" wording only appears once the Gateway really serves the model.
  const selectedAvailabilityLabel = selectedCatalog ? catalogAvailabilityLabel(selectedCatalog, catalog, zh) : null;
  const availabilityIsLive = selectedCatalog?.availability === "available" && Boolean(catalog?.gateway_enabled);
  const selectedCallable = selectedCatalog && isCallable(selectedCatalog, catalog);

  const snippets = {
    env: `# Server only — never expose this value to a browser or mobile app
PUREGAMMA_API_KEY=sk-pg-...
PUREGAMMA_BASE_URL=${baseUrl}
PUREGAMMA_MODEL=${selectedId}`,
    curl: `curl -sS $PUREGAMMA_BASE_URL/chat/completions \\
  -H "Authorization: Bearer $PUREGAMMA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${selectedId}",
    "messages": [{"role": "user", "content": "Hello from PureGamma."}]
  }'`,
    python: `from openai import OpenAI
import os

client = OpenAI(
    api_key=os.environ["PUREGAMMA_API_KEY"],
    base_url=os.environ["PUREGAMMA_BASE_URL"],
)

response = client.chat.completions.create(
    model="${selectedId}",
    messages=[{"role": "user", "content": "Hello from PureGamma."}],
)
print(response.choices[0].message.content)`,
    node: `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.PUREGAMMA_API_KEY,
  baseURL: process.env.PUREGAMMA_BASE_URL,
});

const response = await client.chat.completions.create({
  model: "${selectedId}",
  messages: [{ role: "user", content: "Hello from PureGamma." }],
});
console.log(response.choices[0].message.content);`,
    backend: `# .env.production / Vercel / Railway / Docker secret store
PUREGAMMA_API_KEY=sk-pg-...
PUREGAMMA_BASE_URL=${baseUrl}
PUREGAMMA_MODEL=${selectedId}

# Do not prefix these variables with NEXT_PUBLIC_.
# Do not ship sk-pg keys to the browser, desktop client, or mobile app.`,
    streamTools: `const stream = await client.chat.completions.create({
  model: "${selectedId}",
  stream: true,
  messages: [{ role: "user", content: "Summarize the report." }],
  tools: [{
    type: "function",
    function: {
      name: "lookup_price",
      description: "Read a price from your own service",
      parameters: {
        type: "object",
        properties: { symbol: { type: "string" } },
        required: ["symbol"],
      },
    },
  }],
});`,
  };

  const tabLabel = languages.find(item => item.id === language)?.label ?? language;
  const status = pricingStatus(catalog, selectedCatalog, zh);

  const content = zh ? {
    eyebrow: "PureGamma API · OpenAI Compatible",
    title: "接入 PureGamma API",
    description: "选择模型，配置 .env，再用示例发起请求。API 使用独立预付余额。",
    console: "打开 API 控制台",
    fullDocs: "完整 API 文档",
    models: "模型目录",
    select: "选择模型 ID 可以切换请求示例和价格明细。",
    modelId: "PureGamma 模型 ID",
    upstream: "官方上游 ID",
    context: "上下文",
    output: "最大输出",
    capabilities: "能力",
    overview: "模型概览",
    pricing: "定价",
    parameters: "请求参数",
    backend: "后端配置",
    source: "查看官方价格来源",
    currencyNote: "GLM 官方价格为中国区 CNY SKU。没有获批、可审计的汇率与地区策略前，不能将它作为 USD 钱包的可计费价格。",
    parameterDescription: "请求格式遵循 OpenAI Chat Completions；额外的 Provider 参数仅在模型能力允许时透传。",
    parameterRows: [
      ["model", "必填", "使用当前页面显示的 PureGamma 模型 ID。"],
      ["messages", "必填", "OpenAI messages 数组。"],
      ["stream", "可选", "true 时以 Server-Sent Events 返回。"],
      ["temperature", "0–2", "控制生成随机性；与 top_p 二选一进行调优。"],
      ["top_p", "0–1", "Nucleus sampling；通常不要和 temperature 同时调整。"],
      ["max_tokens", "1–131072", "输出上限；实际模型最大值以目录为准。"],
      ["response_format", "可选", "使用 JSON mode / JSON Schema 前先核对能力。"],
      ["tools / tool_choice", "可选", "函数调用输入不可信；执行前必须验证 schema 与权限。"],
    ],
    backendDescription: "把 Key 留在服务器的密钥管理或环境变量中。Vercel、Railway、Cloud Run、Docker 和自建后端都只需要这三项配置。",
    streamTitle: "流式与工具调用",
    streamDescription: "路由层支持 stream、JSON mode 和 tools。先从 GET /v1/models 核对启用能力；对外部 API、支付、数据库或文件执行工具调用前，请在您的服务端进行授权和参数验证。",
    walletTitle: "独立 API 余额",
    walletDescription: "中转站使用独立预付余额。Stripe 确认的金额 1:1 记入 API 钱包，不会消耗 PureGamma 产品订阅或 Credits。",
    stepKeyDescription: "在 API 控制台创建密钥，首次显示时将它保存到服务端。",
    stepRequest: "发起第一个请求",
    copy: "复制",
    copied: "已复制",
    activeModel: "当前模型",
    catalogNote: "实时模型可用性以带您的 API Key 的 GET /v1/models 返回为准。",
    safety: "不要把 sk-pg Key 写进 NEXT_PUBLIC_ 变量、前端 bundle、移动应用、仓库、截图或工单。疑似泄露时，请在 API 控制台暂停或轮换。",
  } : {
    eyebrow: "PureGamma API · OpenAI Compatible",
    title: "Connect to PureGamma API",
    description: "Choose a model, set the .env variables, then run a request. API calls use your prepaid balance.",
    console: "Open API Console",
    fullDocs: "Full API docs",
    models: "Model catalog",
    select: "Choose a model ID to update the request example and price details.",
    modelId: "PureGamma model ID",
    upstream: "Official upstream ID",
    context: "Context",
    output: "Max output",
    capabilities: "Capabilities",
    overview: "Model overview",
    pricing: "Pricing",
    parameters: "Request parameters",
    backend: "Backend configuration",
    source: "View official pricing source",
    currencyNote: "GLM's official SKU is a China-region CNY price. It cannot become a USD-wallet billable price until an auditable FX and regional policy is approved.",
    parameterDescription: "Requests follow OpenAI Chat Completions. Provider-specific fields are only forwarded when the selected model supports them.",
    parameterRows: [
      ["model", "Required", "Use the PureGamma model ID shown on this page."],
      ["messages", "Required", "A standard OpenAI messages array."],
      ["stream", "Optional", "When true, the response uses Server-Sent Events."],
      ["temperature", "0–2", "Controls randomness; tune it instead of top_p."],
      ["top_p", "0–1", "Nucleus sampling; normally do not tune it with temperature."],
      ["max_tokens", "1–131072", "Output ceiling; check the catalog for the actual model limit."],
      ["response_format", "Optional", "Check capability support before using JSON mode or JSON Schema."],
      ["tools / tool_choice", "Optional", "Tool arguments are untrusted; validate schema and permissions before execution."],
    ],
    backendDescription: "Keep the key in your server-side secret manager or environment. Vercel, Railway, Cloud Run, Docker, and your own backend only need these three values.",
    streamTitle: "Streaming and tool calls",
    streamDescription: "The router supports stream, JSON mode, and tools. Check enabled capability with GET /v1/models first; authorize and validate every tool argument on your server before it reaches an external API, payment, database, or file.",
    walletTitle: "Separate API balance",
    walletDescription: "The Gateway uses its own prepaid balance. A Stripe-confirmed payment credits the API wallet 1:1 and never consumes a PureGamma product subscription or Credits.",
    stepKeyDescription: "Create a key in the console. Save it on your server when it is displayed.",
    stepRequest: "Make your first request",
    copy: "Copy",
    copied: "Copied",
    activeModel: "Selected model",
    catalogNote: "GET /v1/models with your API key is the source of truth for live model availability.",
    safety: "Never put an sk-pg key in a NEXT_PUBLIC_ variable, browser bundle, mobile app, repository, screenshot, or support ticket. Pause or rotate a suspected key in the API Console.",
  };

  const catalogStatus = catalog?.unavailable
    ? modelCopy.preview.catalogUnavailable
    : catalog ? modelCopy.preview.catalogEmpty : modelCopy.stateChecking;
  const search = query.toLowerCase().trim();
  const results = orderedModels.filter(model => {
    if (callableOnly && !isCallable(model, catalog)) return false;
    return [model.display_name, model.id, model.provider, model.provider_display_name, model.provider_model_id]
      .some(field => field?.toLowerCase().includes(search));
  });

  function chooseModel(id: string) {
    setSelectedId(id);
    document.getElementById("developer-api")?.focus();
  }

  return (
    <div className={styles.docs}>
      <section className={styles.hero} id="developer-api" tabIndex={-1} aria-labelledby="api-title">
        <div className={styles.intro}>
          <span className={styles.kicker}><Terminal size={17} aria-hidden />{content.eyebrow}</span>
          <h1 id="api-title">{content.title}</h1>
          <p>{content.description}</p>
          <div className={styles.actions}>
            <Link href={withLocale(locale, "/gateway")}><KeyRound size={16} aria-hidden />{content.console}</Link>
            <a href={docsUrl} target="_blank" rel="noopener noreferrer">{content.fullDocs}<ExternalLink size={15} aria-hidden /></a>
          </div>
          {selectedCatalog && (
            <label className={styles.selection}>
              {content.activeModel}
              <select value={selectedId} onChange={event => setSelectedId(event.target.value)}>
                {orderedModels.map(model => <option key={model.id} value={model.id}>{model.id}</option>)}
              </select>
            </label>
          )}
          {selectedCatalog && <a className={styles.jump} href="#model-details">{content.overview} · {content.pricing}<ArrowRight size={15} aria-hidden /></a>}
        </div>
        {selectedCallable ? (
          <div className={styles.example}>
            <div className={styles.switch} role="group" aria-label={content.stepRequest}>
              {languages.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={id === language} onClick={() => setLanguage(id)}>{label}</button>
              ))}
            </div>
            <CodeBlock language={tabLabel} value={snippets[language]} copyLabel={content.copy} copiedLabel={content.copied} compact />
            <p>{content.stepKeyDescription}</p>
          </div>
        ) : (
          <div className={styles.notice} role="status">
            {selectedCatalog ? (
              <>
                <h2>{zh ? "调用尚未开放" : "API calls are not available"}</h2>
                <p>{selectedAvailabilityLabel} · {status}</p>
                <a className={styles.jump} href="#catalog">{zh ? "查看其他模型" : "Browse other models"} <ArrowRight size={14} aria-hidden /></a>
              </>
            ) : catalogStatus}
          </div>
        )}
      </section>

      <section id="catalog" className={styles.catalog} data-testid="catalog-model-table" aria-labelledby="catalog-heading">
        <div className={styles.tools}>
          <h2 id="catalog-heading">{content.models}</h2>
          {catalogModels.length > 0 && (
            <div className={styles.filters}>
              <label className={styles.search}>
                <Search aria-hidden size={16} />
                <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                  placeholder={zh ? "搜索模型、ID 或供应商" : "Model, ID or provider"}
                  aria-label={zh ? "搜索模型、ID 或供应商" : "Search models, IDs or providers"} />
              </label>
              <label>
                <input type="checkbox" checked={callableOnly} onChange={event => setCallableOnly(event.target.checked)} />
                {zh ? "仅可调用" : "Callable only"}
              </label>
            </div>
          )}
        </div>
        {results.length ? (
          <div className={styles.scroll} role="region" aria-label={content.models} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{modelCopy.preview.catalogName}</th>
                  <th>{modelCopy.preview.catalogId}</th>
                  <th>{modelCopy.preview.catalogAvailability}</th>
                  <th>{zh ? "PureGamma 输入 / 输出价格" : "PureGamma input / output prices"}</th>
                  <th>{zh ? "官方输入 / 输出价格" : "Official input / output prices"}</th>
                  <th>{modelCopy.preview.catalogUpstream}</th>
                </tr>
              </thead>
              <tbody>
                {results.map(model => {
                  const price = model.pricing;
                  const selected = selectedId === model.id;
                  return (
                    <tr key={model.id} data-selected={selected}>
                      <td>
                        <strong>{model.display_name}</strong>
                        <small>{providerLabel(model, model.id) || model.provider}</small>
                      </td>
                      <td><button type="button" onClick={() => chooseModel(model.id)} aria-pressed={selected}>{model.id}</button></td>
                      <td><span data-live={isCallable(model, catalog)}>{availabilityLabel(model, catalog, zh)}</span></td>
                      <td><RatePair rates={price?.final} currency={price?.currency} zh={zh} /></td>
                      <td><RatePair rates={price?.official} currency={price?.currency} zh={zh} /></td>
                      <td><code>{model.provider_model_id || "—"}</code></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div role="status" className={styles.empty}>
            {catalogModels.length ? (
              <>
                {zh ? "没有符合条件的模型。" : "No matching models."}
                <button type="button" onClick={() => { setQuery(""); setCallableOnly(false); }}>
                  {zh ? "清除筛选" : "Clear filters"}
                </button>
              </>
            ) : catalogStatus}
          </div>
        )}
        {results.length > 0 && <p>{content.select}</p>}
      </section>

      {selectedCatalog && (
        <div className={styles.details} id="model-details">
          <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
              <div className="min-w-0 max-w-3xl"><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 bg-bg-panel-muted px-2 py-1 text-11 text-text-pg-muted"><Layers3 className="h-3 w-3" />{providerLabel(selectedCatalog, selectedId) || selectedCatalog.provider}</span><span className="inline-flex max-w-full items-center gap-1 px-2 py-1 text-11 text-text-pg-muted bg-bg-panel-muted"><CircleDollarSign className="h-3 w-3 shrink-0" /><span className="break-words">{status}</span></span>{selectedAvailabilityLabel ? <span className={`inline-flex items-center gap-1 border px-2 py-1 text-11 ${availabilityIsLive ? "border-border-pg-strong font-semibold text-text-pg" : "border-border-pg text-text-pg-muted"}`}>{availabilityIsLive ? <Check className="h-3 w-3" /> : null}{selectedAvailabilityLabel}</span> : null}</div><h2 className="mt-4 text-xl font-semibold text-text-pg sm:text-2xl">{selectedName}</h2><p className="mt-3 text-sm leading-6 text-text-pg-muted">{narrative.detail}</p></div>
              <div className="w-full bg-bg-panel-muted p-3 text-left sm:w-auto sm:text-right rounded-lg"><div className="text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{content.modelId}</div><code className="mt-2 block max-w-full break-all text-xs text-text-pg">{selectedId}</code><div className="mt-3 text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{content.upstream}</div><code className="mt-2 block max-w-full break-all text-xs text-text-pg-muted">{selectedCatalog?.provider_model_id || "—"}</code></div>
            </div>
            <div className="mt-5 grid gap-px bg-border-pg sm:grid-cols-3 rounded-xl overflow-hidden">
              <div className="bg-bg-panel p-4"><div className="text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{content.context}</div><div className="mt-3 text-xl font-semibold text-text-pg">{compactTokens(selectedCatalog?.capabilities.max_context_tokens)}</div><div className="mt-1 text-xs text-text-pg-muted">{narrative.bestFor}</div></div>
              <div className="bg-bg-panel p-4"><div className="text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{content.output}</div><div className="mt-3 text-xl font-semibold text-text-pg">{compactTokens(selectedCatalog?.capabilities.max_output_tokens)}</div><div className="mt-1 text-xs text-text-pg-muted">{zh ? "请求级 max_tokens 控制" : "Controlled by request max_tokens"}</div></div>
              <div className="bg-bg-panel p-4"><div className="text-11 font-semibold uppercase tracking-[0.14em] text-text-pg-dim">{content.capabilities}</div><div className="mt-3 flex flex-wrap gap-1.5">{[["stream", "Stream"], ["tool_calling", "Tools"], ["json_mode", "JSON"], ["reasoning", "Reasoning"]].map(([key, label]) => supports(selectedCatalog, key) ? <span key={key} className="px-1.5 py-0.5 text-11 text-text-pg-muted rounded-lg bg-bg-panel-muted">{label}</span> : null)}</div><div className="mt-3 text-xs text-text-pg-muted">{content.catalogNote}</div></div>
            </div>
          </section>

          <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4"><div><div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-text-pg-dim"><CircleDollarSign className="h-3.5 w-3.5" />{content.pricing}</div><h2 className="mt-2 text-lg font-semibold text-text-pg">{pricingHeading}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-text-pg-muted">{priceComparisonDescription} {tariffPeriod === "peak" && (zh ? "当前为高峰价。" : "Peak rates apply.")}{tariffPeriod === "off_peak" && (zh ? "当前报价为非高峰价。" : "Off-peak rates shown.")}</p></div>{selectedCatalog?.source_reference ? <a href={selectedCatalog.source_reference} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 border border-border-pg px-2.5 py-2 text-xs text-text-pg-muted hover:border-border-pg-strong hover:text-text-pg rounded-lg"><ExternalLink className="h-3.5 w-3.5" />{content.source}</a> : null}</div>
            <div className={styles.rates}><PriceCompare label={zh ? "输入 / cache miss" : "Input / cache miss"} official={official.input} final={final.input} currency={currency} zh={zh} /><PriceCompare label={zh ? "输出" : "Output"} official={official.output} final={final.output} currency={currency} zh={zh} /><PriceCompare label={zh ? "缓存命中" : "Cache hit"} official={official.cache} final={final.cache} currency={currency} zh={zh} /></div>
            {selectedCatalog?.pricing?.status === "requires_currency_policy" ? <p role="status" className="mt-4 border-l-2 border-border-pg-strong pl-3 text-xs leading-5 text-text-pg-muted">{content.currencyNote}</p> : null}
          </section>

          <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><SlidersHorizontal size={18} aria-hidden />{content.parameters}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-text-pg-muted">{content.parameterDescription}</p>
            <div className="mt-5 min-w-0 overflow-x-auto overscroll-x-contain rounded-xl bg-bg-panel-muted" tabIndex={0} role="region" aria-label={content.parameters}><table className="w-full min-w-[640px] text-left text-xs"><thead className="bg-bg-panel-muted text-11 uppercase tracking-[0.14em] text-text-pg-dim"><tr><th className="px-3 py-3 font-medium">{zh ? "参数" : "Parameter"}</th><th className="px-3 py-3 font-medium">{zh ? "类型 / 范围" : "Type / range"}</th><th className="px-3 py-3 font-medium">{zh ? "说明" : "Description"}</th></tr></thead><tbody>{content.parameterRows.map(([name, range, description]) => <tr key={name} className="border-t border-border-pg align-top"><td className="px-3 py-3 font-mono text-text-pg">{name}</td><td className="px-3 py-3 text-text-pg-muted">{range}</td><td className="px-3 py-3 leading-5 text-text-pg-muted">{description}</td></tr>)}</tbody></table></div>
          </section>

          <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><ServerCog size={18} aria-hidden />{content.backend}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-text-pg-muted">{content.backendDescription}</p>{selectedCallable ? <div className="mt-5 min-w-0 max-w-full"><CodeBlock language=".env.production" value={snippets.backend} copyLabel={content.copy} copiedLabel={content.copied} /></div> : <p role="status" className="mt-5 rounded-xl bg-bg-panel-muted p-4 text-sm text-text-pg-muted">{zh ? "当前部署尚不能调用此模型，接入示例将在 Gateway 启用且价格审核通过后显示。" : "This model cannot be called on this deployment. Integration examples appear after Gateway is enabled and pricing is approved."}</p>}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl"><div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-text-pg-dim"><Zap className="h-3.5 w-3.5" />{content.streamTitle}</div><p className="mt-3 text-sm leading-6 text-text-pg-muted">{content.streamDescription}</p>{selectedCallable ? <div className="mt-4"><CodeBlock language="TypeScript" value={snippets.streamTools} copyLabel={content.copy} copiedLabel={content.copied} compact /></div> : null}</section>
            <section className="min-w-0 max-w-full border border-border-pg bg-bg-panel p-4 sm:p-5 rounded-xl"><div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-text-pg-dim"><WalletCards className="h-3.5 w-3.5" />{content.walletTitle}</div><p className="mt-3 text-sm leading-6 text-text-pg-muted">{catalog?.gateway_enabled ? content.walletDescription : zh ? "当前预览未开放 Gateway 充值或 API 付款。" : "API top-ups and payments are unavailable on this preview."}</p><div className="mt-5 border-t border-border-pg pt-4 text-xs leading-5 text-text-pg-muted"><LockKeyhole className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom" />{content.safety}</div></section>
          </div>
        </div>
      )}
    </div>
  );
}
