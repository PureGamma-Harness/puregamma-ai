"""Offline replay of Flash 1214 streaming formats. No provider calls or tool execution."""

from __future__ import annotations

import json
from types import SimpleNamespace

import httpx
import pytest

from apps.api.config import Settings
from packages.agents.llm import deepseek_provider
from packages.agents.llm.schemas import ChatMessage
from packages.gateway.contracts import GatewayProviderError
from packages.gateway.providers.deepseek import DeepSeekGatewayProvider


def _gateway(monkeypatch, frames):
    requests = []

    def handle(request):
        requests.append(json.loads(request.content))
        body = "".join("data: " + (f if isinstance(f, str) else json.dumps(f)) + "\n\n" for f in frames)
        return httpx.Response(200, text=body, headers={"Content-Type": "text/event-stream"})

    client = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: client(transport=httpx.MockTransport(handle), **kw))
    provider = DeepSeekGatewayProvider(Settings(
        gateway_deepseek_api_key="fixture",
        gateway_deepseek_base_url="https://example.invalid/v1",
    ))
    return requests, provider.stream("deepseek-flash", {"messages": [{"role": "user", "content": "two metrics"}]})


def _chunk(*calls, reason=None):
    delta = {"tool_calls": list(calls)} if calls else {}
    return {"choices": [{"index": 0, "delta": delta, "finish_reason": reason}]}


def _start(index, identity):
    return {"index": index, "id": identity, "type": "function", "function": {"name": "metric", "arguments": "{"}}


def _tail(index):
    return {"index": index, "function": {"arguments": f'"number":{index}}}'}}


def test_gateway_preserves_parallel_fragment_order_and_provider_usage(monkeypatch):
    final = _chunk(reason="tool_calls")
    final["usage"] = {"prompt_tokens": 14, "completion_tokens": 23, "completion_tokens_details": {"reasoning_tokens": 8}}
    requests, events = _gateway(monkeypatch, [
        _chunk(_start(0, "first"), _start(1, "second")), _chunk(_tail(1)), _chunk(_tail(0)), final, "[DONE]",
    ])
    chunks = list(events)
    assert requests[0]["model"] == "deepseek-flash"
    assert requests[0]["stream_options"]["include_usage"] is True
    assert [chunk.delta["tool_calls"] for chunk in chunks[:3]] == [
        [_start(0, "first"), _start(1, "second")], [_tail(1)], [_tail(0)],
    ]
    assert chunks[-2].finish_reason == "tool_calls"
    assert chunks[-2].usage.output_tokens == 23
    assert chunks[-2].usage.reasoning_tokens == 8
    assert chunks[-1].done


@pytest.mark.parametrize("reason", ["stop", "length", "content_filter"])
def test_gateway_allows_usage_only_trailer(monkeypatch, reason):
    _, events = _gateway(monkeypatch, [
        _chunk(reason=reason), {"choices": [], "usage": {"completion_tokens": 5}}, "[DONE]",
    ])
    chunks = list(events)
    assert chunks[0].finish_reason == reason
    assert chunks[1].usage.output_tokens == 5
    assert chunks[-1].done


@pytest.mark.parametrize("frames", [
    [_chunk(_start(0, "first"))],
    [_chunk(_start(0, "first")), "[DONE]"],
    [_chunk(_start(0, "first")), _chunk(reason="tool_calls")],
    [_chunk(_start(0, "first")), "invalid-json", _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_start(0, "first")), _chunk(_start(0, "second")), _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_start(0, "first"), _start(1, "first")), _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_tail(0)), _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_start(1, "second")), _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_start(True, "second")), _chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(_start(0, "first")), _chunk(reason="stop"), "[DONE]"],
    [_chunk(reason="tool_calls"), "[DONE]"],
    [_chunk(reason="stop"), _chunk(_start(0, "first")), "[DONE]"],
    [_chunk(reason="aborted"), "[DONE]"],
    [{"choices": [{"delta": {"function_call": {"name": "legacy"}}, "finish_reason": "stop"}]}, "[DONE]"],
    [{"error": {"message": "sensitive-detail"}}, "[DONE]"],
])
def test_gateway_incomplete_call_never_yields_success(monkeypatch, frames):
    _, events = _gateway(monkeypatch, frames)
    with pytest.raises(GatewayProviderError) as caught:
        for event in events:
            assert not event.done
    assert caught.value.code == "DEEPSEEK_INCOMPLETE_STREAM"
    assert "sensitive-detail" not in str(caught.value)
    assert caught.value.retryable is False


@pytest.mark.parametrize("reported,expected", [(0, 0), (23, 23), (None, 2)])
def test_agent_usage_and_elapsed_time(monkeypatch, reported, expected):
    provider = deepseek_provider.DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls, logs = [], []
    clock = iter((10.0, 10.125))
    monkeypatch.setattr(deepseek_provider, "time", SimpleNamespace(perf_counter=lambda: next(clock)))
    monkeypatch.setattr(deepseek_provider, "log_llm_call", lambda db, **kw: logs.append(kw))

    def create(**kwargs):
        calls.append(kwargs)
        return iter([SimpleNamespace(
            usage=SimpleNamespace(prompt_tokens=0, completion_tokens=reported),
            choices=[SimpleNamespace(delta=SimpleNamespace(content="two words"), finish_reason="stop")],
        )])

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    chunks = list(provider.stream_chat([ChatMessage("user", "hi")], task_type="agent_chat"))
    assert calls[0]["stream_options"] == {"include_usage": True}
    assert chunks[0].delta == "two words"
    assert chunks[-1].done
    assert chunks[-1].completion_tokens == logs[0]["completion_tokens"] == expected
    assert chunks[-1].prompt_tokens == logs[0]["prompt_tokens"] == 0
    assert logs[0]["latency_ms"] == 125


def test_non_streamed_zero_counts_and_retry_latency(monkeypatch):
    provider = deepseek_provider.DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls, logs = [], []
    clock = iter((1.0, 1.4))
    monkeypatch.setattr(deepseek_provider, "time", SimpleNamespace(perf_counter=lambda: next(clock), sleep=lambda _: None))
    monkeypatch.setattr(deepseek_provider, "log_llm_call", lambda db, **kw: logs.append(kw))

    def create(**kwargs):
        calls.append(kwargs)
        if len(calls) == 1:
            raise TimeoutError("retry")
        return SimpleNamespace(
            usage=SimpleNamespace(prompt_tokens=0, completion_tokens=0),
            choices=[SimpleNamespace(message=SimpleNamespace(content="response"), finish_reason="stop")],
        )

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    result = provider.chat([ChatMessage("user", "hi")], task_type="report")
    assert result.total_tokens == 0
    assert len(calls) == 2 and len(logs) == 1
    assert logs[0]["latency_ms"] == 400


def test_agent_partial_output_is_never_retried(monkeypatch):
    provider = deepseek_provider.DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls, logs, delays = [], [], []
    monkeypatch.setattr(deepseek_provider, "time", SimpleNamespace(perf_counter=lambda: 10.0, sleep=delays.append))
    monkeypatch.setattr(deepseek_provider, "log_llm_call", lambda db, **kw: logs.append(kw))

    def create(**kwargs):
        calls.append(kwargs)
        yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="partial"))])
        raise TimeoutError("stream interrupted")

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    chunks = provider.stream_chat([ChatMessage("user", "hi")], task_type="agent_chat")
    assert next(chunks).delta == "partial"
    with pytest.raises(RuntimeError, match="stream interrupted"):
        next(chunks)
    assert logs[0]["status"] == "failed"
    assert len(calls) == 1 and not delays


def _whole(index, arguments):
    call = _start(index, f"c{index}")
    call["function"]["arguments"] = arguments
    return call


@pytest.mark.parametrize("arguments", [
    "{", "", "[]", "null", "0", '"text"', "{}{}", '{"v":NaN}', '{"v":Infinity}', '{"v":' + "[" * 1200,
])
def test_gateway_rejects_incomplete_or_nonobject_arguments(monkeypatch, arguments):
    _, events = _gateway(monkeypatch, [
        _chunk(_whole(0, "{}"), _whole(1, arguments)), _chunk(reason="tool_calls"), "[DONE]",
    ])
    with pytest.raises(GatewayProviderError) as caught:
        for event in events:
            assert not event.done and event.finish_reason is None
    assert caught.value.code == "DEEPSEEK_INCOMPLETE_STREAM"


@pytest.mark.parametrize("modification", [
    {"id": "other"}, {"type": "computer"}, {"function": {"arguments": "}", "name": "other"}},
])
def test_gateway_rejects_changed_fragment_identity(monkeypatch, modification):
    part = {"index": 0, "function": {"arguments": "}"}, **modification}
    _, events = _gateway(monkeypatch, [
        _chunk(_start(0, "first")), _chunk(part, reason="tool_calls"), "[DONE]",
    ])
    with pytest.raises(GatewayProviderError):
        list(events)


def test_gateway_no_arg_call_and_repeated_identity(monkeypatch):
    start = _start(1, "second")
    end = _start(1, "second")
    end["function"]["arguments"] = '"field":"金额"}'
    _, events = _gateway(monkeypatch, [
        _chunk(start), _chunk(_whole(0, "{}")), _chunk(end, reason="tool_calls"), "[DONE]",
    ])
    chunks = list(events)
    assert chunks[-2].finish_reason == "tool_calls" and chunks[-1].done


@pytest.mark.parametrize("reason", ["length", "content_filter"])
def test_gateway_truncation_preserves_non_tool_finish(monkeypatch, reason):
    _, events = _gateway(monkeypatch, [_chunk(_start(0, "first"), reason=reason), "[DONE]"])
    chunks = list(events)
    assert chunks[0].finish_reason == reason and chunks[-1].done


@pytest.mark.parametrize("per_call,total", [(10, 50), (12, 12)])
def test_gateway_enforces_utf8_limits_per_call_and_across_calls(monkeypatch, per_call, total):
    from packages.gateway.providers import deepseek

    monkeypatch.setattr(deepseek, "_MAX_ARGUMENT_BYTES", per_call)
    monkeypatch.setattr(deepseek, "_MAX_TOTAL_BYTES", total)
    # 11 UTF-8 bytes for the first call, 13 in all.
    _, events = _gateway(monkeypatch, [
        _chunk(_start(0, "first"), _whole(1, "{}")),
        _chunk({"index": 0, "function": {"arguments": '"a":"元"}'}}, reason="tool_calls"), "[DONE]",
    ])
    with pytest.raises(GatewayProviderError):
        list(events)


@pytest.mark.parametrize("bad", [
    {"type": "computer"}, {"index": 128}, {"id": "x" * 257}, {"id": " "},
    {"function": {"arguments": "{}", "name": "x" * 257}},
])
def test_gateway_checks_first_fragment_limits(monkeypatch, bad):
    _, events = _gateway(monkeypatch, [_chunk({**_whole(0, "{}"), **bad}, reason="tool_calls"), "[DONE]"])
    with pytest.raises(GatewayProviderError):
        list(events)
