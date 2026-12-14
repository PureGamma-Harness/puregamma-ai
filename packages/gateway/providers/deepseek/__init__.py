from __future__ import annotations

import json
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import httpx

from apps.api.config import Settings
from packages.gateway.contracts import GatewayProviderError, GatewayStreamEvent
from packages.gateway.providers.openai_compatible import OfficialOpenAICompatibleProvider
from packages.gateway.registry import provider_registry


# Gateway limits on the transient argument buffers for one chat completion.
_MAX_CALLS = 128
_MAX_ARGUMENT_BYTES = 256 * 1024
_MAX_TOTAL_BYTES = 1024 * 1024


def _reject_constant(value: str) -> None:
    raise ValueError("Expected a JSON number")


@dataclass
class _ToolCall:
    identity: str
    name: str
    arguments: bytearray = field(default_factory=bytearray, repr=False)

    def complete(self) -> bool:
        try:
            result = json.loads(self.arguments.decode("utf-8"), parse_constant=_reject_constant)
        except (ValueError, RecursionError):
            return False
        return isinstance(result, dict)


class DeepSeekGatewayProvider(OfficialOpenAICompatibleProvider):
    provider_name = "deepseek"
    api_key_setting = "gateway_deepseek_api_key"
    base_url_setting = "gateway_deepseek_base_url"

    @staticmethod
    def _invalid_stream() -> GatewayProviderError:
        # A malformed tool fragment must not reach a second provider or its error log.
        return GatewayProviderError(
            "DEEPSEEK_INCOMPLETE_STREAM",
            "DeepSeek returned an incomplete or invalid chat stream",
            retryable=False,
        )

    def _chat_payload(self, response: httpx.Response) -> dict[str, Any]:
        """Validate before the shared adapter can default a missing choice to an empty result."""
        try:
            payload = super()._chat_payload(response)
            if not isinstance(payload, dict) or "error" in payload:
                raise ValueError
            choices = payload.get("choices")
            if not isinstance(choices, list) or len(choices) != 1 or not isinstance(choices[0], dict):
                raise ValueError
            message = choices[0].get("message")
            if not isinstance(message, dict) or message.get("role", "assistant") != "assistant":
                raise ValueError
            if message.get("content") is not None and not isinstance(message["content"], str):
                raise ValueError
            if message.get("function_call") is not None:
                raise ValueError
            reason = choices[0].get("finish_reason")
            calls = message.get("tool_calls")
            pending: dict[int, _ToolCall] = {}
            seen_ids: set[str] = set()
            remaining = _MAX_TOTAL_BYTES
            if calls is not None:
                if not isinstance(calls, list) or len(calls) > _MAX_CALLS:
                    raise ValueError
                for index, call in enumerate(calls):
                    # Array position is implicit in complete replies. Keep the wire shape intact.
                    if not isinstance(call, dict) or call.get("index", index) != index:
                        raise ValueError
                    remaining = self._merge_fragment({"index": index, **call}, pending, seen_ids, remaining)
            self._validate_finish(reason, pending)
            if reason in ("length", "content_filter"):
                # No fragments have been sent yet, so partial actions can be withheld entirely.
                message.pop("tool_calls", None)
            return payload
        except (ValueError, RecursionError, GatewayProviderError):
            raise GatewayProviderError(
                "DEEPSEEK_INCOMPLETE_COMPLETION",
                "DeepSeek returned an incomplete or invalid chat completion",
                retryable=False,
            ) from None

    def _stream_payload(self, data: str) -> dict[str, Any]:
        payload = super()._stream_payload(data)
        if not isinstance(payload, dict) or "error" in payload:
            raise self._invalid_stream()
        choices = payload.get("choices")
        if not isinstance(choices, list) or len(choices) > 1:
            raise self._invalid_stream()
        if not choices:
            if not isinstance(payload.get("usage"), dict):
                raise self._invalid_stream()
        elif not isinstance(choices[0], dict) or not isinstance(choices[0].get("delta"), dict):
            raise self._invalid_stream()
        return payload

    def _merge_fragment(
        self,
        fragment: Any,
        pending: dict[int, _ToolCall],
        seen_ids: set[str],
        remaining: int,
    ) -> int:
        if not isinstance(fragment, dict):
            raise self._invalid_stream()
        index = fragment.get("index")
        function = fragment.get("function")
        if type(index) is not int or not 0 <= index < _MAX_CALLS or not isinstance(function, dict):
            raise self._invalid_stream()
        identity = fragment.get("id")
        name = function.get("name")
        kind = fragment.get("type")
        call = pending.get(index)
        if call is None:
            if (
                kind != "function"
                or not isinstance(identity, str) or not 0 < len(identity) <= 256
                or not identity.strip() or identity in seen_ids
                or not isinstance(name, str) or not 0 < len(name) <= 256 or not name.strip()
            ):
                raise self._invalid_stream()
            seen_ids.add(identity)
            call = pending[index] = _ToolCall(identity, name)
        elif (
            kind not in (None, "function")
            or identity not in (None, call.identity)
            or name not in (None, call.name)
        ):
            raise self._invalid_stream()

        piece = function.get("arguments", "")
        limit = min(remaining, _MAX_ARGUMENT_BYTES - len(call.arguments))
        if not isinstance(piece, str) or len(piece) > limit:
            raise self._invalid_stream()
        try:
            encoded = piece.encode("utf-8")
        except UnicodeError:
            raise self._invalid_stream() from None
        if len(encoded) > limit:
            raise self._invalid_stream()
        call.arguments.extend(encoded)
        return remaining - len(encoded)

    def _validate_finish(self, reason: Any, pending: dict[int, _ToolCall]) -> None:
        if reason == "tool_calls":
            if not pending or max(pending) != len(pending) - 1:
                raise self._invalid_stream()
            if not all(call.complete() for call in pending.values()):
                raise self._invalid_stream()
        elif reason not in ("stop", "length", "content_filter") or (reason == "stop" and pending):
            raise self._invalid_stream()

    def stream(self, model: str, request: dict[str, Any]) -> Iterator[GatewayStreamEvent]:
        """Keep interleaved tool calls separate. Never synthesize success on EOF."""
        pending: dict[int, _ToolCall] = {}
        seen_ids: set[str] = set()
        remaining = _MAX_TOTAL_BYTES
        finished = False
        for event in super().stream(model, request):
            if event.done:
                if not finished:
                    raise self._invalid_stream()
                yield event
                return
            if finished and (event.delta or event.finish_reason is not None):
                raise self._invalid_stream()
            if event.delta.get("function_call") is not None:
                raise self._invalid_stream()
            calls = event.delta.get("tool_calls")
            if calls is not None:
                if not isinstance(calls, list):
                    raise self._invalid_stream()
                for fragment in calls:
                    remaining = self._merge_fragment(fragment, pending, seen_ids, remaining)
            reason = event.finish_reason
            if reason is not None:
                self._validate_finish(reason, pending)
                pending.clear()
                finished = True
            yield event
        raise self._invalid_stream()


@provider_registry.register("deepseek")
def create_provider(settings: Settings, metadata: dict) -> DeepSeekGatewayProvider:
    return DeepSeekGatewayProvider(settings, metadata)
