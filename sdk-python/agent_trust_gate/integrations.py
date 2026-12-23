import json
from typing import Any, Callable, Dict, List
from .client import AgentTrustGateClient


def get_langchain_tools(client: AgentTrustGateClient = None) -> List[Any]:
    """Return LangChain StructuredTool instances for AgentTrustGate on Base Mainnet."""
    try:
        from langchain_core.tools import StructuredTool
    except ImportError as exc:
        raise ImportError("Install langchain-core to use LangChain tools: pip install langchain-core") from exc

    gate = client or AgentTrustGateClient()

    def _get_trust_status(agent_address: str) -> str:
        return json.dumps(gate.get_agent_trust_status(agent_address))

    def _get_provider_access(agent_address: str, provider_address: str) -> str:
        allowed = gate.has_site_access(agent_address, provider_address)
        return json.dumps({"allowed": allowed, "agent_address": agent_address, "provider_address": provider_address})

    return [
        StructuredTool.from_function(
            func=_get_trust_status,
            name="get_agent_trust_status",
            description="Get an AI agent's on-chain subscription tier, reputation score (0-100), expiry, suspension status, and ERC-8004 ID on Base Mainnet.",
        ),
        StructuredTool.from_function(
            func=_get_provider_access,
            name="get_provider_access",
            description="Check whether an AI agent currently has active HTTP 402 paid access to a service provider wallet on Base Mainnet.",
        ),
    ]


def get_crewai_tools(client: AgentTrustGateClient = None) -> List[Any]:
    """Return CrewAI BaseTool instances for AgentTrustGate on Base Mainnet."""
    try:
        from crewai.tools import BaseTool
    except ImportError as exc:
        raise ImportError("Install crewai to use CrewAI tools: pip install crewai") from exc

    gate = client or AgentTrustGateClient()

    class AgentTrustStatusTool(BaseTool):
        name: str = "get_agent_trust_status"
        description: str = "Get an AI agent's on-chain tier, reputation (0-100), expiry, suspension status, and ERC-8004 ID on Base Mainnet."

        def _run(self, agent_address: str) -> str:
            return json.dumps(gate.get_agent_trust_status(agent_address))

    class ProviderAccessTool(BaseTool):
        name: str = "get_provider_access"
        description: str = "Verify whether an AI agent has active paid access to a provider address on Base Mainnet."

        def _run(self, agent_address: str, provider_address: str) -> str:
            allowed = gate.has_site_access(agent_address, provider_address)
            return json.dumps({"allowed": allowed, "agent_address": agent_address, "provider_address": provider_address})

    return [AgentTrustStatusTool(), ProviderAccessTool()]


def get_autogen_functions(client: AgentTrustGateClient = None) -> List[Callable[..., str]]:
    """Return typed Python callables compatible with AutoGen and LlamaIndex agents."""
    gate = client or AgentTrustGateClient()

    def get_agent_trust_status(agent_address: str) -> str:
        """Get an AI agent's on-chain tier, reputation (0-100), expiry, suspension status, and ERC-8004 ID on Base."""
        return json.dumps(gate.get_agent_trust_status(agent_address))

    def get_provider_access(agent_address: str, provider_address: str) -> str:
        """Check whether an AI agent holds active access to a provider address on Base Mainnet."""
        allowed = gate.has_site_access(agent_address, provider_address)
        return json.dumps({"allowed": allowed, "agent_address": agent_address, "provider_address": provider_address})

    return [get_agent_trust_status, get_provider_access]


def get_openai_tool_schemas() -> List[Dict[str, Any]]:
    """Return OpenAI Function Calling / Agents SDK JSON schemas for AgentTrustGate."""
    return [
        {
            "type": "function",
            "function": {
                "name": "get_agent_trust_status",
                "description": "Get an AI agent's on-chain tier, reputation score (0-100), expiry, and ERC-8004 ID on Base Mainnet.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "agent_address": {"type": "string", "description": "0x wallet address of the AI agent"}
                    },
                    "required": ["agent_address"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_provider_access",
                "description": "Verify whether an AI agent has active paid access to a provider wallet on Base Mainnet.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "agent_address": {"type": "string", "description": "0x wallet address of the AI agent"},
                        "provider_address": {"type": "string", "description": "0x wallet address of the service provider"},
                    },
                    "required": ["agent_address", "provider_address"],
                },
            },
        },
    ]