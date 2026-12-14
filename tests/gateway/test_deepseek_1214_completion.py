"""Offline DeepSeek reply checks at the gateway and platform SDK boundaries."""

from types import SimpleNamespace

import httpx
import pytest

from apps.api.config import Settings
from packages.agents.llm import deepseek_provider
from packages.agents.llm.schemas import ChatMessage
from packages.gateway.contracts import GatewayProviderError
from packages.gateway.providers import deepseek


def _chat(monkeypatch, payload):
    def handle(request):
        if isinstance(payload, str):
            return httpx.Response(200, text=payload)
        return httpx.Response(200, json=payload)

    client = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: client(transport=httpx.MockTransport(handle), **kw))
    provider = deepseek.DeepSeekGatewayProvider(Settings(
        gateway_deepseek_api_key="fixture", gateway_deepseek_base_url="https://example.invalid/v1",
    ))
    return provider.chat("deepseek-flash", {"messages": [{"role": "user", "content": "two metrics"}]})


def _call(identity, args="{}"):
    return {"id": identity, "type": "function", "function": {"name": "metric", "arguments": args}}


def _reply(*calls, reason="tool_calls", content=None):
    msg = {"role": "assistant", "content": content, "tool_calls": list(calls)}
    return {
        "choices": [{"message": msg, "finish_reason": reason}],
        "usage": {"prompt_tokens": 14, "completion_tokens": 23},
    }


def test_parallel_completion_preserves_order_and_does_not_invent_stream_indexes(monkeypatch):
    calls = [_call("a", '{"currency":"元"}'), _call("b")]
    result = _chat(monkeypatch, _reply(*calls))
    assert result.tool_calls == calls
    assert result.finish_reason == "tool_calls" and result.usage.output_tokens == 23
    assert result.raw == _reply(*calls)


@pytest.mark.parametrize("payload", [
    "{", [], {"error": {"message": "private-detail"}}, {"choices": []},
    {"choices": [{"message": {"content": "text"}}]},
    {"choices": [{"message": "text", "finish_reason": "stop"}]},
    {"choices": [{"message": {"tool_calls": {}}, "finish_reason": "stop"}]},
    {"choices": [{"message": {"function_call": {"name": "legacy"}}, "finish_reason": "stop"}]},
    _reply(), _reply(_call("a"), reason="stop"), _reply(reason="aborted"),
    _reply(_call("a", '{"private-detail":')), _reply(_call("a", "[]")),
    _reply(_call("a"), _call("a")), _reply({**_call("a"), "index": 1}),
    _reply({**_call("a"), "type": "other"}), _reply(_call("a", '{"x":NaN}')),
])
def test_invalid_completion_cannot_become_a_successful_gateway_result(monkeypatch, payload):
    with pytest.raises(GatewayProviderError) as caught:
        _chat(monkeypatch, payload)
    assert caught.value.code == "DEEPSEEK_INCOMPLETE_COMPLETION"
    assert caught.value.retryable is False
    assert "private-detail" not in str(caught.value)


def test_completion_uses_the_same_utf8_budget_as_streams(monkeypatch):
    monkeypatch.setattr(deepseek, "_MAX_TOTAL_BYTES", 12)
    with pytest.raises(GatewayProviderError):
        _chat(monkeypatch, _reply(_call("a", '{"a":"元"}'), _call("b")))


@pytest.mark.parametrize("reason", ["length", "content_filter"])
def test_incomplete_completions_preserve_reason_and_usage_but_never_offer_actions(monkeypatch, reason):
    result = _chat(monkeypatch, _reply(_call("a", "{"), reason=reason, content="partial"))
    assert result.finish_reason == reason and result.content == "partial"
    assert result.usage.input_tokens == 14 and result.tool_calls == []


def test_text_only_completion_without_tools(monkeypatch):
    result = _chat(monkeypatch, {"choices": [{"message": {"content": "ok"}, "finish_reason": "stop"}]})
    assert result.content == "ok" and result.tool_calls == []


def _chunk(text=None, reason=None, **extra):
    return SimpleNamespace(choices=[SimpleNamespace(
        delta=SimpleNamespace(content=text, **extra), finish_reason=reason,
    )])


def _text_stream(monkeypatch, frames):
    provider = deepseek_provider.DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls, logs = [], []

    def create(**kwargs):
        calls.append(kwargs)
        return iter(frames)

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    monkeypatch.setattr(deepseek_provider, "time", SimpleNamespace(perf_counter=lambda: 1.0, sleep=lambda _: None))
    monkeypatch.setattr(deepseek_provider, "log_llm_call", lambda db, **kw: logs.append(kw))
    return provider.stream_chat([ChatMessage("user", "hi")], task_type="agent_chat"), calls, logs


@pytest.mark.parametrize("frames", [
    [], [_chunk("partial")], [_chunk("partial"), _chunk(reason="length")],
    [_chunk("partial"), _chunk(reason="content_filter")], [_chunk(reason="aborted")],
    [_chunk("partial", "stop"), _chunk("late")], [_chunk("ok", "stop"), _chunk(reason="stop")],
    [_chunk(reason="stop", reasoning_content="private-detail")],
    [_chunk("partial"), _chunk(reason="stop", tool_calls=[_call("a")])],
])
def test_text_stream_requires_a_final_answer_and_stop_before_success(monkeypatch, frames):
    events, calls, logs = _text_stream(monkeypatch, frames)
    with pytest.raises(RuntimeError, match="incomplete") as caught:
        for event in events:
            assert not event.done
    assert len(calls) == 1 and [row["status"] for row in logs] == ["failed"]
    assert "private-detail" not in logs[0]["error_message"] + str(caught.value)


def test_text_stream_accepts_reasoning_and_usage_after_stop(monkeypatch):
    events, calls, logs = _text_stream(monkeypatch, [
        _chunk(reasoning_content="private-detail"), _chunk("final", "stop"),
        SimpleNamespace(choices=[], usage=SimpleNamespace(prompt_tokens=2, completion_tokens=11)),
    ])
    output = list(events)
    assert len(output) == 2 and output[0].delta == "final"
    assert output[1].done and output[1].completion_tokens == 11
    assert len(calls) == 1 and logs[0]["status"] == "success"


@pytest.mark.parametrize("text,reason", [("partial", "length"), ("partial", None), ("  ", "stop")])
def test_platform_report_requires_a_complete_text_answer(monkeypatch, text, reason):
    provider = deepseek_provider.DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls, logs = [], []

    def create(**kwargs):
        calls.append(kwargs)
        return SimpleNamespace(choices=[SimpleNamespace(
            message=SimpleNamespace(content=text), finish_reason=reason,
        )])

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    monkeypatch.setattr(deepseek_provider, "log_llm_call", lambda db, **kw: logs.append(kw))
    with pytest.raises(RuntimeError, match="incomplete"):
        provider.chat([ChatMessage("user", "hi")], task_type="report")
    assert len(calls) == 1 and [row["status"] for row in logs] == ["failed"]
