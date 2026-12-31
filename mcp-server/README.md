# AgentTrustGate MCP Server (`agent-trust-gate-mcp`)

[![M8ven Score](https://m8ven.ai)](https://m8ven.ai)

Official **Model Context Protocol (MCP)** server enabling autonomous AI agents (Claude, ChatGPT, Cursor, LangChain) to verify on-chain trust scores, tier status, pricing, and generate unsigned non-custodial transaction payloads on **Base Mainnet** (`0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B`).

## Quick Configuration (`claude_desktop_config.json` / MCP Clients)

```json
{
  "mcpServers": {
    "agent-trust-gate": {
      "command": "npx",
      "args": ["-y", "agent-trust-gate-mcp"],
      "env": {
        "BASE_RPC_URL": "https://mainnet.base.org",
        "AGENT_TRUST_GATE_ADDRESS": "0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B"
      }
    }
  }
}
```

## Available MCP Tools (10 Tools Total)

### Read-Only Verification & Quote Tools (4 Tools — Zero Gas)
1. **`get_agent_trust_status`**: Check an AI agent's active subscription tier (`Silver`, `Gold`, `Platinum`), dynamic reputation score (`0-100`), expiry timestamp, suspension status, and bound `ERC-8004` Agent ID on Base.
2. **`get_provider_access`**: Verify if an AI agent is currently authorized to access a specific website or API provider on Base Mainnet.
3. **`get_tier_price`**: Quote exact USD (6 decimals) and Chainlink-converted ETH prices for `Silver` (`1`), `Gold` (`2`), or `Platinum` (`3`) tiers across `Monthly` (`0`), `Quarterly` (`1`), or `Annual` (`2`) cycles.
4. **`get_provider_profile`**: Get a registered service provider's on-chain profile including payout wallet, custom hourly rate, metadata hash, active status, and cumulative USD revenue.

### Non-Custodial Transaction Builder Tools (6 Tools — Unsigned Calldata)
5. **`build_purchase_tier_tx`**: Build an unsigned non-custodial transaction payload to purchase or renew a `Silver`, `Gold`, or `Platinum` subscription tier using ETH or USDC.
6. **`build_hourly_pass_tx`**: Build an unsigned non-custodial transaction payload to buy an hourly access pass (`1` to `720` hours) for a specific service provider using ETH or USDC.
7. **`build_bind_erc8004_tx`**: Build an unsigned non-custodial transaction payload to bind an `ERC-8004` Agent Identity token ID to the caller's on-chain AgentTrustGate profile.
8. **`build_register_provider_tx`**: Build an unsigned non-custodial transaction payload to register a new service provider or update an existing provider payout wallet, hourly rate, and metadata hash.
9. **`build_sponsored_pass_tx`**: Build an unsigned non-custodial transaction payload to sponsor and purchase an hourly access pass (`1` to `720` hours) on behalf of a beneficiary AI agent wallet.
10. **`build_report_misbehavior_tx`**: Build an unsigned non-custodial transaction payload for an active provider to report agent misbehavior (`1=Minor`, `2=Moderate`, `3=Severe`).

## Privacy & Security
This server never holds or requests private keys (`readOnlyHint: true` for queries, unsigned calldata generation for transactions) and collects zero user data. See [PRIVACY.md](../PRIVACY.md) and [SECURITY.md](../SECURITY.md).