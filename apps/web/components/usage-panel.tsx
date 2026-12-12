"use client";

import { useRef, useState } from "react";
import { Activity } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/charts";
import { getGatewayUsage, type GatewayUsage, type GatewayUsageBreakdownRow } from "@/lib/api";
import type { Locale } from "@/i18n/routing";
import styles from "./usage-panel.module.css";

type Props = { locale: Locale; initialUsage: GatewayUsage };
type Range = Pick<GatewayUsage, "start" | "end" | "granularity">;
type Query = Range & { model: string; api_key_id: string };
const day = 86400000;
const periodDays = [1, 7, 30, 90];
const money = (value: string) => `$${Number(value || 0).toFixed(4)}`;

function trailingRange(days: number): Range {
  const end = Date.now();
  return {
    start: new Date(end - days * day).toISOString(),
    end: new Date(end).toISOString(),
    granularity: days === 1 ? "hour" : "day",
  };
}

function UsageTable({ rows, byKey = false, locale }: { rows: GatewayUsageBreakdownRow[]; byKey?: boolean; locale: Locale }) {
  const zh = locale === "zh";
  const title = byKey ? (zh ? "按密钥拆解" : "By API key") : (zh ? "按模型拆解" : "By model");
  const number = new Intl.NumberFormat(locale);
  return (
    <div className={styles.tableCard}>
      <h3>{title}</h3>
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={title}>
        <table aria-label={title}>
          <thead><tr>
            <th scope="col">{byKey ? (zh ? "密钥" : "Key") : (zh ? "模型" : "Model")}</th>
            <th scope="col">{zh ? "请求数" : "Requests"}</th>
            <th scope="col">{zh ? "输入" : "Input"}</th>
            <th scope="col">{zh ? "输出" : "Output"}</th>
            <th scope="col">{zh ? "缓存" : "Cache"}</th>
            <th scope="col">{zh ? "平均延迟" : "Avg latency"}</th>
            <th scope="col">{zh ? "消费" : "Spend"}</th>
          </tr></thead>
          <tbody>{rows.map(row =>
            <tr key={byKey ? row.api_key_id : row.model}>
              <th scope="row">{byKey ? <>{row.name || row.api_key_id}{row.prefix && <small>{row.prefix}…</small>}</> : row.model}</th>
              <td>{number.format(row.requests)}</td>
              <td>{number.format(row.input_tokens)}</td>
              <td>{number.format(row.output_tokens)}</td>
              <td>{number.format(row.cache_tokens)}</td>
              <td>{number.format(Math.round(row.avg_latency_ms))} ms</td>
              <td>{money(row.cost_usd)}</td>
            </tr>
          )}</tbody>
        </table>
      </div>
    </div>
  );
}

function optionsFor(usage: GatewayUsage) {
  const models = new Set<string>();
  const keys = new Map<string, string>();
  for (const item of usage.by_model) if (item.model) models.add(item.model);
  for (const item of usage.by_key) if (item.api_key_id) keys.set(item.api_key_id, item.name || item.prefix || item.api_key_id);
  return { models, keys };
}

function UsageCharts({ usage, locale }: { usage: GatewayUsage; locale: Locale }) {
  const zh = locale === "zh";
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", month: "short", day: "numeric",
    ...(usage.granularity === "hour" ? { hour: "2-digit", minute: "2-digit", hour12: false } as const : {})
  });
  const data = usage.buckets.map(bucket => ({ ...bucket, uncached: Math.max(0, bucket.input_tokens - bucket.cache_tokens), date: format.format(new Date(bucket.bucket)), cost: Number(bucket.cost_usd) }));
  const chartAxes = [
    <CartesianGrid key="grid" vertical={false} stroke="var(--usage-line)" strokeDasharray="3 5" />,
    <XAxis key="time" dataKey="date" stroke="var(--usage-muted)" axisLine={false} tickLine={false} minTickGap={20} tick={{ fontSize: 11 }} />,
    <YAxis key="value" stroke="var(--usage-muted)" axisLine={false} tickLine={false} width={49} tick={{ fontSize: 11 }} />,
  ];
  const singlePoint = data.length === 1;
  return <div className={styles.charts}>
    <figure><figcaption>{zh ? "Tokens 趋势" : "Tokens over time"}</figcaption>
      <div className={styles.plot}><ResponsiveContainer>
        <AreaChart data={data}>{chartAxes}<Tooltip content={<ChartTooltip />} />
          <Area dataKey="uncached" name={zh ? "未缓存输入" : "Uncached input"} stackId="tokens" stroke="var(--usage-amber)" fill="var(--usage-amber)" fillOpacity={0.36} dot={singlePoint} isAnimationActive={false} />
          <Area dataKey="output_tokens" name={zh ? "输出" : "Output"} stackId="tokens" stroke="var(--usage-teal)" fill="var(--usage-teal)" fillOpacity={0.3} dot={singlePoint} isAnimationActive={false} />
          <Area dataKey="cache_tokens" name={zh ? "缓存" : "Cache"} stackId="tokens" stroke="var(--usage-violet)" fill="var(--usage-violet)" fillOpacity={0.24} dot={singlePoint} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer></div>
      <div className={styles.legend}><span>{zh ? "未缓存输入" : "Uncached input"}</span><span>{zh ? "输出" : "Output"}</span><span>{zh ? "缓存" : "Cache"}</span></div>
    </figure>
    <figure><figcaption>{zh ? "请求与错误" : "Requests and errors"}</figcaption>
      <div className={styles.plot}><ResponsiveContainer>
        <BarChart data={data}>{chartAxes}<Tooltip content={<ChartTooltip />} />
          <Bar dataKey="success" name={zh ? "成功" : "Success"} fill="var(--usage-teal)" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="errors" name={zh ? "错误" : "Errors"} fill="var(--usage-negative)" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer></div>
      <div className={`${styles.legend} ${styles.requestLegend}`}><span>{zh ? "成功" : "Success"}</span><span>{zh ? "错误" : "Errors"}</span></div>
    </figure>
    <figure><figcaption>{zh ? "消费金额" : "Spend"} <small>USD</small></figcaption>
      <div className={styles.plot}><ResponsiveContainer>
        <AreaChart data={data}>{chartAxes}<Tooltip formatter={value => [money(String(value)), "USD"]} contentStyle={{ background: "var(--usage-paper)", borderColor: "var(--usage-line)", color: "var(--usage-text)" }} />
          <Area dataKey="cost" name="USD" stroke="var(--usage-amber)" fill="var(--usage-amber)" fillOpacity={.22} dot={singlePoint} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer></div>
    </figure>
    <figure><figcaption>{zh ? "平均延迟" : "Average latency"} <small>ms</small></figcaption>
      <div className={styles.plot}><ResponsiveContainer>
        <LineChart data={data}>{chartAxes}<Tooltip content={<ChartTooltip />} />
          <Line dataKey="avg_latency_ms" name="ms" stroke="var(--usage-violet)" strokeWidth={2} dot={singlePoint} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer></div>
    </figure>
  </div>;
}

export function UsagePanel({ locale, initialUsage }: Props) {
  const zh = locale === "zh";
  const [usage, setUsage] = useState(initialUsage);
  const [query, setQuery] = useState<Query>(() => ({
    ...(initialUsage.start && initialUsage.end ? { start: initialUsage.start, end: initialUsage.end, granularity: initialUsage.granularity } : trailingRange(7)),
    model: "", api_key_id: "",
  }));
  const [period, setPeriod] = useState<number | null>(7);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rangeError, setRangeError] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(Boolean(initialUsage.unavailable));
  const [options, setOptions] = useState(() => optionsFor(initialUsage));
  const latestRequest = useRef(0);

  const load = async (next: Query) => {
    const requestId = ++latestRequest.current;
    setQuery(next);
    setLoading(true);
    setFailed(false);
    try {
      const result = await getGatewayUsage(locale, next);
      if (requestId !== latestRequest.current) return;
      if (result.unavailable) {
        setFailed(true);
        return;
      }
      setUsage(result);
      const found = optionsFor(result);
      setOptions(previous => ({
        models: new Set([...previous.models, ...found.models]),
        keys: new Map([...previous.keys, ...found.keys]),
      }));
    } catch {
      if (requestId === latestRequest.current) setFailed(true);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  };

  const applyDates = () => {
    if (!startDate || !endDate) return;
    const start = Date.parse(startDate);
    // Date inputs select whole UTC days. The API uses an exclusive end time.
    const end = Date.parse(endDate) + day;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || end - start > 90 * day) {
      setRangeError(zh ? "请选择连续 1 至 90 天的日期范围。" : "Choose a date range of 1–90 days.");
      return;
    }
    setRangeError("");
    setPeriod(null);
    void load({ ...query, start: new Date(start).toISOString(), end: new Date(end).toISOString(), granularity: end - start <= 2 * day ? "hour" : "day" });
  };

  const totals = usage.totals;
  const number = new Intl.NumberFormat(locale);
  const metrics = [
    { label: zh ? "总 Tokens" : "Total tokens", value: number.format(totals.input_tokens + totals.output_tokens), detail: zh ? "输入与输出" : "Input and output" },
    { label: zh ? "请求数" : "Requests", value: number.format(totals.requests), detail: zh ? `${number.format(totals.success)} 次成功` : `${number.format(totals.success)} successful` },
    { label: zh ? "消费" : "Spend", value: money(totals.cost_usd), detail: zh ? "按零售价计费 · USD" : "Retail pricing · USD" },
    { label: zh ? "平均延迟" : "Avg latency", value: `${number.format(Math.round(totals.avg_latency_ms))} ms`, detail: `${zh ? "峰值" : "Peak"} ${number.format(totals.max_latency_ms)} ms` },
    { label: zh ? "输入 Tokens" : "Input tokens", value: number.format(totals.input_tokens), detail: zh ? "含缓存输入" : "Includes cached input" },
    { label: zh ? "输出 Tokens" : "Output tokens", value: number.format(totals.output_tokens), detail: zh ? `含 ${number.format(totals.reasoning_tokens)} 推理 Tokens` : `Includes ${number.format(totals.reasoning_tokens)} reasoning tokens` },
    { label: zh ? "缓存 Tokens" : "Cache tokens", value: number.format(totals.cache_tokens), detail: zh ? "命中缓存输入" : "Cache-hit input" },
    { label: zh ? "错误数" : "Errors", value: number.format(totals.errors), detail: zh ? "非 200 响应" : "Non-200 responses", warning: totals.errors > 0 },
  ];
  const hasData = usage.buckets.some(bucket => bucket.requests > 0);

  return <section className={styles.panel} aria-label={zh ? "用量分析" : "Usage analytics"}>
    <div className={styles.heading}>
      <h2>{zh ? "用量分析" : "Usage analytics"}</h2>
      <div className={styles.periods} aria-label={zh ? "时间范围" : "Time range"} role="group">
        {periodDays.map(days => <button type="button" key={days} aria-pressed={period === days} onClick={() => {
          setPeriod(days);
          setRangeError("");
          void load({ ...query, ...trailingRange(days) });
        }}>{days === 1 ? (zh ? "24 小时" : "24h") : `${days}${zh ? " 天" : "d"}`}</button>)}
      </div>
    </div>
    <form className={styles.filters} onSubmit={event => { event.preventDefault(); applyDates(); }}>
      <label>{zh ? "起始日期" : "From"} <small>UTC</small>
        <input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} />
      </label>
      <label>{zh ? "结束日期" : "To"} <small>UTC</small>
        <input type="date" value={endDate} onChange={event => setEndDate(event.target.value)} />
      </label>
      <button className={styles.apply} type="submit" disabled={!startDate || !endDate}>{zh ? "应用" : "Apply"}</button>
      <label>{zh ? "模型" : "Model"}
        <select value={query.model} onChange={e => void load({ ...query, model: e.target.value })}>
          <option value="">{zh ? "全部模型" : "All models"}</option>
          {Array.from(options.models).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label>{zh ? "API 密钥" : "API key"}
        <select value={query.api_key_id} onChange={e => void load({ ...query, api_key_id: e.target.value })}>
          <option value="">{zh ? "全部密钥" : "All keys"}</option>
          {Array.from(options.keys).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </form>
    {rangeError && <p className={styles.warning} role="alert">{rangeError}</p>}
    {loading ? <p className={styles.state} role="status">{zh ? "正在读取用量…" : "Loading usage…"}</p> :
      failed ? <div className={styles.state} role="status">
        <strong>{zh ? "用量数据暂不可用。" : "Usage data is unavailable."}</strong>
        <span>{zh ? "请确认已登录且网关已启用。" : "Check that you are signed in and the gateway is enabled."}</span>
        <button type="button" onClick={() => void load(query)}>{zh ? "重试" : "Retry"}</button>
      </div> : <>
        <dl className={styles.metrics}>
          {metrics.map(metric => <div key={metric.label}>
            <dt>{metric.label}</dt>
            <dd className={metric.warning ? styles.warning : undefined}>{metric.value}</dd>
            <dd className={styles.note}>{metric.detail}</dd>
          </div>)}
        </dl>
        {hasData ? <>
          <UsageCharts usage={usage} locale={locale} />
          <UsageTable rows={usage.by_model} locale={locale} />
          {usage.by_key.length > 0 && <UsageTable rows={usage.by_key} byKey locale={locale} />}
        </> : <div className={styles.state}>
          <Activity aria-hidden size={20} /><strong>{zh ? "该时间范围内暂无调用记录" : "No calls in this range"}</strong>
          <span>{zh ? "调整日期范围或先发起一次 API 调用。" : "Adjust the range or make your first API call."}</span>
        </div>}
      </>}
  </section>;
}
