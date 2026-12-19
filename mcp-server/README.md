# AgentTrustGate MCP Server (`agent-trust-gate-mcp`)

[![M8ven Verified](https://m8ven.ai/badge/mcp/sameralnemary/agenttrustgate?variant=verified)](https://m8ven.ai/mcp/sameralnemary/agenttrustgate?s=readme)

Official **Model Context Protocol (MCP)** server enabling autonomous AI agents (Claude, ChatGPT, Cursor, LangChain) to verify on-chain trust scores, tier status, pricing, and HTTP 402 site access on **Base Mainnet** (`0x3db1C9EAC03636C3738864e9Ee5275FB8035b148`).

## Quick Configuration (`claude_desktop_config.json` / MCP Clients)

```json
{
  "mcpServers": {
    "agent-trust-gate": {
      "command": "npx",
      "args": ["-y", "agent-trust-gate-mcp"],
      "env": {
        "BASE_RPC_URL": "https://base.org",
        "AGENT_TRUST_GATE_ADDRESS": "0x3db1C9EAC03636C3738864e9Ee5275FB8035b148"
      }
    }
  }
}
```

## Available Read-Only Tools
1. **`check_agent_trust_status`**: Query an AI agent's active tier (`Silver`, `Gold`, `Platinum`), dynamic reputation score (`0-100`), expiry timestamp, suspension status, and bound `ERC-8004` Agent ID.
2. **`verify_provider_access`**: Verify if an AI agent holds valid access rights to a specific provider wallet on Base.
3. **`quote_tier_price`**: Fetch real-time USD and Chainlink-quoted ETH prices for any subscription tier and billing cycle.

## Privacy & Security
This server is strictly read-only (`readOnlyHint: true`, `destructiveHint: false`) and collects zero user data. See [PRIVACY.md](../PRIVACY.md) and [SECURITY.md](../SECURITY.md).


