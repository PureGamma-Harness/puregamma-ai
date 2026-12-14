# DeepSeek Provider
PureGamma AI uses a provider abstraction for LLM calls. DeepSeek is supported through the OpenAI-compatible chat completion API.

The official [December 14 update](https://api-docs.deepseek.com/updates/) maps `deepseek-flash` to **DeepSeek-V4.1-Flash-1214** with unchanged API pricing. The gateway exposes this dated release as `metadata.alias_target` on both Flash entries. The official alias rolls forward. Confirm the model behind any custom endpoint separately. Keep the existing pricing approval and availability checks.

Self-hosted weights are on [Hugging Face](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214) and [ModelScope](https://modelscope.cn/models/deepseek-ai/DeepSeek-V4.1-Flash-1214). Use the served ID of a separately configured deployment. Model selection grants no desktop or trading permissions.

## Environment
```text
LLM_PROVIDER=deepseek
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_THINKING_MODE=disabled
DEEPSEEK_REASONING_EFFORT=high
DEEPSEEK_TIMEOUT_SECONDS=60
```
Keep `DEEPSEEK_API_KEY` out of documentation, tests, screenshots, and commits. Use local `.env` for development and a secret manager in production.
## Model identity
- `deepseek-flash` is the model to configure. `settings.deepseek_effective_model` normalises any retired name to the model that actually serves it.
- PG accepts the legacy names `deepseek-v4-flash`, `deepseek-v4-flash-0731` and `deepseek-v4-flash-vision-exp`. PureGamma records them as `deepseek-flash` so logs, ledgers and metrics name the model that really ran.
- `deepseek-v4-pro` is **not** rewritten. DeepSeek continues to serve Pro independently.
- A model the caller explicitly names is never swapped for DeepSeek.
## Thinking mode
- V4.1 Flash enables thinking with `effort=high` **by default**. In that mode DeepSeek ignores `temperature`, `presence_penalty` and `frequency_penalty`, bills reasoning tokens as output, and returns the chain of thought separately as `reasoning_content`.
- Platform paths (Agent chat, streaming, daily reports) disable it with `{"thinking": {"type": "disabled"}}`, which is why `DEEPSEEK_THINKING_MODE=disabled` is the production default.
- When thinking is enabled, `temperature` and `max_tokens` are not sent: a reasoning budget placed at the cap can consume the whole response and return empty `content`.
- Requests that carry `tools` must return each prior turn's `reasoning_content` or DeepSeek answers `400`. Thinking is therefore never enabled on a platform path that follows up on a tool call.
## Flash 1214 streaming and parallel tools

The platform provider records elapsed milliseconds on each logged call, including retry delays. Stream usage comes from the [official completion totals](https://api-docs.deepseek.com/api/create-chat-completion/). The local estimate applies only while a count is missing. A content delta alongside a usage report is never charged twice.

The API Gateway forwards tool fragments in arrival order. Collect each function's arguments by `tool_calls[].index` and pair the result with its original call ID. Wait for `finish_reason=tool_calls` and the final `[DONE]` marker before using any call. Discard partial calls on errors, truncation or filtering. Invalid frames, conflicting IDs and missing terminal events produce `DEEPSEEK_INCOMPLETE_STREAM`. A client must validate each completed function's arguments and permissions. The gateway never executes those functions.

Custom hosts using the DeepSeek plugin must return one streaming choice, a finish reason and the SSE `[DONE]` marker. A separate usage trailer is allowed. The first fragment at each zero-based call index must supply a unique ID, type `function` and a name. Subsequent fragments can omit these fields or repeat the same values. Only a complete JSON object is accepted for each function at `finish_reason=tool_calls`. Send `{}` for no arguments. The plugin holds up to 128 calls with names and IDs of at most 256 characters each, 256 KiB of UTF-8 arguments per call and 1 MiB across the response. These are local validation limits. A `length` or `content_filter` result may contain partial arguments and must never trigger tool execution.

### Completion checks

Non-streaming gateway calls use the same function validation and byte limits. Send one assistant choice with an explicit finish reason. The array order supplies each call's position, so no stream index is required. Malformed replies return `DEEPSEEK_INCOMPLETE_COMPLETION`. On `length` or `content_filter`, the gateway retains the text, usage and finish reason and withholds partial calls. Use `tool_calls` for functions. The legacy `function_call` field is unsupported by this plugin.

The platform's direct SDK path expects one visible text answer and `finish_reason=stop` for both reports and chat. Reasoning-only frames may precede the answer and a usage trailer may follow it. EOF before a stop or a truncated response records a failed call without replaying the request. Transport errors before the first visible token still use the existing retry policy. The agent emits `run.failed` and marks the draft as failed. The next question uses the context window ending at its own user message. Failed drafts and later questions stay outside that window.

Replay the local cases with `python -m pytest tests/gateway/test_deepseek_1214_completion.py tests/gateway/test_deepseek_1214_streaming.py tests/unit/test_deepseek_1214_agent_run.py`. They use synthetic SDK and HTTP responses.

## Runtime Behavior
- `packages/agents/llm/provider_factory.py` selects `mock`, `openai`, or `deepseek`.
- Missing `DEEPSEEK_API_KEY` automatically falls back to `MockLLMProvider`.
- Report and playbook generation call the provider through the shared abstraction.
- The provider uses bounded timeout, retry, and exponential backoff.
- Structured JSON calls use `response_format={"type":"json_object"}` when requested.
## Logging
LLM calls are logged to `LLMCallLog` with:
- provider
- model
- task type
- locale
- prompt summary
- token counts
- estimated cost
- status
- error message
The log stores a redacted prompt summary only. API keys, secret-like fields, tokens, passwords, and phone-like values are replaced with `[REDACTED]`.
Admin endpoints:
```text
GET /admin/llm-status
GET /admin/llm-calls
GET /admin/llm-cost-summary
GET /admin/system-status
```
## Cost Configuration
Costs are configured in `config/llm_costs.yaml`. The default values are conservative placeholders. Update the rates from the active provider contract before using the cost dashboard for finance reporting.
The credit system includes:
- `deepseek_report_generation = 10`
- `deepseek_playbook_generation = 30`
These are high-cost action names for entitlement and policy wiring. Current report generation keeps the existing report/playbook credit charge path and logs provider usage separately.
## Local Smoke Test
```bash
python3 -m pytest tests/unit/test_llm_provider.py
curl http://localhost:8000/health
```
Expected health fields include:
```json
{
  "llm_provider": "deepseek",
  "llm_model": "deepseek-flash",
  "deepseek_configured": true
}
```
