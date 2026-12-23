# agent-trust-gate (Python Client & Agent Framework Integrations)

Zero-dependency Python client and native tool adapters for **AgentTrustGate** on **Base Mainnet** (Chain ID: 8453). Verify on-chain AI agent reputation, subscription tiers, ERC-8004 identity, and HTTP 402 paid access without centralized databases.

## Installation

```bash
# Core zero-dependency client
pip install agent-trust-gate

# Optional framework extras
pip install "agent-trust-gate[langchain]"
pip install "agent-trust-gate[crewai]"
```

## Quickstart (Core Client)

```python
from agent_trust_gate import AgentTrustGateClient

client = AgentTrustGateClient(
    provider_address="0xYourProviderWalletAddress"
)

# 1. Verify HTTP 402 / subscription site access
allowed = client.has_site_access("0xAgentWalletAddress")

# 2. Query on-chain tier, reputation (0-100), and ERC-8004 ID
status = client.get_agent_trust_status("0xAgentWalletAddress")
print(status)
```

## AI Agent Framework Integrations

### LangChain
```python
from agent_trust_gate import get_langchain_tools

tools = get_langchain_tools()
# Pass tools directly to create_react_agent or AgentExecutor
```

### CrewAI
```python
from agent_trust_gate import get_crewai_tools

tools = get_crewai_tools()
# Pass tools directly to CrewAI Agent(tools=tools)
```

### AutoGen & LlamaIndex
```python
from agent_trust_gate import get_autogen_functions

functions = get_autogen_functions()
```

### OpenAI Agents SDK / Function Calling
```python
from agent_trust_gate import get_openai_tool_schemas

schemas = get_openai_tool_schemas()
```

## Verified Protocol Contract (Base Mainnet)
- **Contract Address:** 0x3db1C9EAC03636C3738864e9Ee5275FB8035b148
- **Documentation:** https://sameralnemary.github.io/AgentTrustGate/
- **Source Code:** https://github.com/SamerAlnemary/AgentTrustGate