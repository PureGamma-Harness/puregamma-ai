"""A dropped DeepSeek reply must take the agent's existing failure path."""

from types import SimpleNamespace

from apps.api.config import Settings
from apps.api.services import agent_answer_service, agent_service
from packages.agents.llm.deepseek_provider import DeepSeekProvider
from packages.database.models import AgentMessage, UsageEvent, User


def test_unfinished_flash_answer_cannot_complete_or_reenter_agent_context(db, monkeypatch):
    user = User(email="offline@example.invalid", name="offline", plan="Max", credit_balance=1000)
    db.add(user)
    db.commit()
    provider = DeepSeekProvider(Settings(deepseek_api_key="fixture"))
    calls = []

    def create(**kwargs):
        calls.append(kwargs)
        yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="unfinished draft"))])
        # Transport closed before the SDK received a finish reason.

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(provider, "_client", lambda **kw: client)
    monkeypatch.setattr(agent_service, "get_agent_llm_provider", lambda *args, **kw: provider)
    monkeypatch.setattr(agent_service.AgentToolRegistry, "plan", lambda *args, **kw: [])
    monkeypatch.setattr(agent_answer_service, "classify_intent", lambda *args, **kw: None)
    conversation = agent_service.create_conversation(db, user)
    run = agent_service.start_run(db, user, conversation, "Explain the word correlation")
    frames = agent_service.stream_run(db, user, run.id, "en")
    stored = []
    events = list(agent_service.with_run_events(
        frames, run.id, persist=lambda run_id, seq, name, payload: stored.append(name),
    ))
    assert stored[-1] == "run.failed"
    assert "message.delta" not in stored and "message.completed" not in stored
    assert len(calls) == 1 and any("unfinished draft" in frame for frame in events)
    assert "run.failed" in events[-1] and not any("message.completed" in frame for frame in events)
    db.refresh(run)
    assert run.status == db.get(AgentMessage, run.assistant_message_id).status == "failed"
    assert not db.query(UsageEvent).filter_by(idempotency_key=f"agent-run:{run.id}").count()
    followup = agent_service.start_run(db, user, conversation, "Explain the word covariance")
    messages = agent_service._context_messages(db, conversation, followup.user_message_id)
    assert not any("unfinished draft" in message.content for message in messages)
