"""Optional AgentForge Runtime 0.1.3 stdio host for a single Shisi voice turn."""

import asyncio
import json
from pathlib import Path
import re
import sys
import tempfile

from agentforge_runtime import RuntimeHost, RuntimePrincipal, RuntimeService, RuntimeSettings
from agentforge_runtime import EnginePlugin, ToolDefinition, ToolRegistry, __version__
from agentforge_runtime.adapters.native import NativeExecutor
from agentforge_runtime.host import dispatch
from agentforge_runtime.native.events import LoopEvent
from agentforge_runtime.native.tool_schema import ToolContext, ToolInvocation


def receive():
    packet = sys.stdin.buffer.readline(8193)
    if len(packet) > 8192 or not packet.endswith(b"\n"):
        raise ValueError("invalid frame")
    return json.loads(packet)


def send(kind, **fields):
    print(json.dumps({"type": kind, **fields}, separators=(",", ":")), flush=True)


class VoiceTransport:
    """Project validated Shisi decisions onto native AF tool calls using only local refs."""

    def __init__(self, names):
        self.names = names
        self.calls = 0
        self.done = False
        self.pending = None

    async def loop(self, *, cancel_event, agent_id, org_id, user_id, conversation_id, message_id, **_):
        # AF hosts the voice-specific engine. Actual inference and provider
        # accounting belong to Shisi, so there are no simulated model frames.
        while not self.done:
            if cancel_event.is_set():
                raise asyncio.CancelledError()
            send("model")
            decision = receive()
            if decision == {"type": "done"}:
                self.done = True
                break
            self.calls += 1
            name, ref = decision.get("name"), decision.get("ref")
            if (decision.get("type") != "call" or name not in self.names or
                    type(ref) is not int or ref != self.calls or ref > 4):
                raise ValueError("invalid decision")
            self.pending = (name, ref)
            result = await dispatch(
                ToolInvocation(f"step_{ref}", name, {"ref": ref}),
                ToolContext(agent_id=agent_id, org_id=org_id, user_id=user_id,
                            conversation_id=conversation_id, message_id=message_id, iteration=ref),
            )
            if result.status != "success" or self.pending is not None:
                raise RuntimeError("tool rejected")
        yield LoopEvent("loop_end", {"content": "done", "completion": {
            "version": 1, "outcome": "completed", "stop_reason": "answered",
            "completed_todo_ids": [], "unresolved_todo_ids": [],
        }})

    def tool(self, name):
        async def invoke(args, _context):
            if self.done or self.pending != (name, args.get("ref")):
                raise ValueError("unexpected invocation")
            self.pending = None
            send("invoke", name=name, ref=args["ref"])
            value = receive()
            if value not in ({"type": "done"}, {"type": "observed"}):
                raise ValueError("invalid result")
            self.done = value["type"] == "done"
            return {"observed": True}

        return ToolDefinition(
            name, name, "Resolve one authorized Shisi reference.",
            {"type": "object", "properties": {"ref": {"type": "integer", "minimum": 1, "maximum": 4}},
             "required": ["ref"], "additionalProperties": False},
            invoke, read_only=True, effect_class="none",
        )


async def main():
    start = receive()
    names = start["tools"]
    if (__version__ != "0.1.3" or start.get("type") != "start" or start.get("version") != 1
            or start.get("maxCalls") != 4 or not isinstance(names, list) or not 1 <= len(names) <= 32
            or not all(re.fullmatch("[a-z][a-z0-9_]{0,47}", n) for n in names)
            or len(names) != len(set(names))):
        raise ValueError("incompatible host")
    transport = VoiceTransport(names)
    host = RuntimeHost(
        model_transport=transport,
        tool_registry=ToolRegistry([transport.tool(name) for name in names]),
        settings=RuntimeSettings(
            default_model="shisi", runtime_model="shisi", task_routing_mode="off",
        ),
    )
    principal = RuntimePrincipal("shisi", "voice", "one-turn", allowed_tools=frozenset(names),
                                 allowed_engines=frozenset({"shisi_voice"}))
    with tempfile.TemporaryDirectory(prefix="voice-", dir=Path.cwd()) as tmp:
        root = Path(tmp)
        service = RuntimeService(
            "sqlite:///" + str(root / "turn.db"), profiles={"default": host},
            workspace_root=root / "workspace", max_concurrent_runs=1,
            engines=[EnginePlugin("shisi_voice", "1", lambda h: NativeExecutor(h, loop=transport.loop))],
        )
        try:
            run = await service.create_run(principal, {
                "objective": "Run this voice turn using the approved reference tools.",
                "engine": "shisi_voice", "tools": names, "budget": {"max_tool_calls": 4, "max_parallel": 1, "timeout_s": 32},
            }, idempotency_key="one-voice-turn")
            await service.run_ready_once()
            view = await service.get_run(principal, run["id"])
            if (view["status"] != "completed" or not transport.done or transport.pending
                    or view["used"]["tool_calls"] != transport.calls):
                raise RuntimeError("incomplete AF run")
        finally:
            await service.close()
    send("complete")


if __name__ == "__main__":
    asyncio.run(main())
