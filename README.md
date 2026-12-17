# AgentTrustGate

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25311343.svg)](https://doi.org/10.5281/zenodo.25311343) [![NPM SDK](https://shields.io)](https://npmjs.com) [![MCP Server](https://shields.io)](https://npmjs.com) [![PyPI](https://shields.io)](https://pypi.org)

**Autonomous, Non-Custodial On-Chain AI Agent Identity Enhancement, Dynamic Reputation Engine, and HTTP 402 Access-Pass Protocol on Base.**

`AgentTrustGate` enables websites, APIs, media endpoints, and AI micro-services to monetize and rate-limit autonomous AI agent traffic with zero backend databases, zero custody risk, and instant USDC settlement.

## Core Architecture

- **100% Non-Custodial & Non-Refundable Settlement:** All USDC payments settle atomically within the transaction (`70%` to Provider payout wallet / `30%` to Protocol Treasury on provider hourly passes; `100%` to Treasury on global Silver/Gold/Platinum tiers).
- **Optional ERC-8004 Identity Linking:** Agents can optionally bind their existing `ERC-8004` on-chain ID for an immediate `+10` reputation boost without blocking unlinked agents.
- **Dynamic Reputation Engine (`0..100`):** Rewards early/on-time renewals and multi-month commitments while penalizing late renewals and revoking privileges after 3 distinct provider misbehavior reports within 7 days.

## Quick Integration for Providers

### Node.js / Express

```bash
npm install agent-trust-gate-sdk
```
```javascript
const express = require("express");
const { AgentTrustGateSDK } = require("agent-trust-gate-sdk");

const app = express();
const gate = new AgentTrustGateSDK({
  rpcUrl: "https://mainnet.base.org",
  contractAddress: "0x3db1C9EAC03636C3738864e9Ee5275FB8035b148",
  providerAddress: "YOUR_PROVIDER_WALLET_ADDRESS"
});

app.use("/api/data", gate.expressMiddleware());
```

### Python (Zero-Dependency)

```bash
pip install agent-trust-gate
```
```python
from agent_trust_gate import AgentTrustGateClient

gate = AgentTrustGateClient(
    contract_address="0x3db1C9EAC03636C3738864e9Ee5275FB8035b148",
    provider_address="YOUR_PROVIDER_WALLET_ADDRESS"
)

if not gate.has_site_access(agent_wallet_address):
    pass # Return HTTP 402 Payment Required
```

## License

MIT

## Official Base Mainnet Deployment (Verified)

- **Network:** Base Mainnet (Chain ID: `8453`)
- **Contract Address:** `0x3db1C9EAC03636C3738864e9Ee5275FB8035b148` (Verified on BaseScan)
- **Accepted Settlement Assets:**
  - **Native ETH** (Dynamic Chainlink ETH/USD Oracle pricing)
  - **USDC (Circle):** `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`
  - **DAI (Decentralized):** `0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb`

### AI Agent MCP Server (Model Context Protocol)
```bash
npx agent-trust-gate-mcp
```