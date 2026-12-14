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
