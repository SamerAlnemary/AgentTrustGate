# AgentTrustGate v3.0

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25311343.svg)](https://doi.org/10.5281/zenodo.25311343) [![M8ven Score](https://m8ven.ai/badge/mcp/sameralnemary/agenttrustgate)](https://m8ven.ai/mcp/sameralnemary/agenttrustgate?s=readme) [![agent-trust-gate-mcp MCP server - quality and maintenance score on Glama](https://glama.ai/mcp/servers/SamerAlnemary/AgentTrustGate/badges/score.svg)](https://glama.ai/mcp/servers/SamerAlnemary/AgentTrustGate) [![npm SDK](https://shields.io/npm/v/agent-trust-gate-sdk?label=npm%20SDK&color=cb3837)](https://npmjs.com/package/agent-trust-gate-sdk) [![npm MCP](https://shields.io/npm/v/agent-trust-gate-mcp?label=npm%20MCP&color=cb3837)](https://npmjs.com/package/agent-trust-gate-mcp) [![PyPI](https://shields.io/pypi/v/agent-trust-gate?label=PyPI&color=3775a9)](https://pypi.org/project/agent-trust-gate)

**Autonomous, Non-Custodial On-Chain AI Agent Identity Enhancement, Dynamic Reputation Engine, and Multi-Asset HTTP 402 Access Protocol on Base.**

`AgentTrustGate` enables websites, APIs, media endpoints, and AI micro-services to monetize and rate-limit autonomous AI agent traffic with zero backend databases, zero custody risk, and instant multi-asset settlement.

## Core Architecture

- **100% Non-Custodial & Non-Refundable Settlement:** All payments settle atomically within the transaction (`70%` to Provider payout wallet / `30%` to Protocol Treasury on provider hourly passes; `100%` to Treasury on global Silver/Gold/Platinum tiers).
- **Sovereign Multi-Asset Support:** Settle natively in **ETH** (via Chainlink ETH/USD Price Feed), **USDC**, or decentralized **DAI**, including sponsored payments (`purchaseTierFor` / `buyProviderHourlyPassFor`) for enterprise treasuries and `x402` facilitators.
- **Optional ERC-8004 Identity Linking:** Agents can optionally bind their existing `ERC-8004` on-chain ID for an immediate `+10` reputation boost without blocking unlinked agents.
- **Dynamic Reputation Engine (`0..100`):** Rewards early/on-time renewals and multi-month commitments while penalizing late renewals and revoking privileges after 3 distinct provider misbehavior reports within 7 days.

## Official Base Mainnet Deployment (Verified)

- **Network:** Base Mainnet (Chain ID: `8453`)
- **Contract Address:** `0x3db1C9EAC03636C3738864e9Ee5275FB8035b148` (Exact-Match Verified on BaseScan)
- **Accepted Settlement Assets:**
  - **Native ETH** (Dynamic Chainlink ETH/USD Oracle pricing: `0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70`)
  - **USDC (Circle):** `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`
  - **DAI (Decentralized):** `0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb`

## Quick Integration for Providers & AI Agents

### 1. Node.js / Express SDK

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

### 2. Python Zero-Dependency Client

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
    pass  # Return HTTP 402 Payment Required
```

### 3. AI Agent MCP Server (Model Context Protocol)

```bash
npx agent-trust-gate-mcp
```

## Protocol Architecture & Visual Diagrams

### 1. System Overview & HTTP 402 Security Gate

![AgentTrustGate v3.0 Architecture](assets/architecture-overview.jpeg)

> **Architectural Summary:** Incoming traffic from autonomous LLM agents, MCP servers, and enterprise fleets passes through a zero-database `HTTP 402` security gate verified against Base Mainnet (`0x3db1C9EAC03636C3738864e9Ee5275FB8035b148`), routing **70%** of provider pass fees directly to publishers and **30%** to the protocol treasury with zero fund custody.

### 2. Zero-Database HTTP 402 Request Lifecycle

![HTTP 402 Request Flow](assets/http402-request-flow.jpeg)

> **Execution Flow:** Unverified agent requests (`GET /api/data`) receive a deterministic `HTTP 402 Payment Required` challenge. Upon atomic on-chain settlement, subsequent requests pass sub-millisecond, zero-gas edge verification via `hasSiteAccess(agent, provider)`.

### 3. Sovereign Multi-Asset Settlement & Chainlink Oracle

![Multi-Asset Settlement](assets/multi-asset-settlement.jpeg)

> **Multi-Asset Routing:** Supports Native ETH (dynamically priced via the Chainlink ETH/USD feed), 6-decimal USDC, 18-decimal DAI, and sponsored payments (`purchaseTierFor` / `buyProviderHourlyPassFor`) for enterprise treasuries and `x402` facilitators.

### 4. Dynamic Know-Your-Agent (KYA) Reputation Engine

![KYA Reputation Engine](assets/kya-reputation-engine.jpeg)

> **Trust & Slashing Mechanics:** Bounded `0-100` reputation score combining positive trust signals (`ERC-8004` identity binding `+10`, annual commitment `+25`, Platinum 12-seat fleet inheritance) with automated risk controls (15-day dormancy decay and 3-provider auto-suspension).

### 5. Developer & AI Agent Integration Ecosystem (NPM, PyPI & MCP)

![Developer Ecosystem](assets/developer-ecosystem.jpeg)

> **Plug-and-Play Integration:** Production-ready packages across **NPM** (`agent-trust-gate-sdk`), **PyPI** (`agent-trust-gate`), and a native **Model Context Protocol** server (`agent-trust-gate-mcp`) enabling autonomous AI agent self-verification.

## Documentation, Security & Licensing

- **Technical Whitepaper:** [WHITEPAPER.md](WHITEPAPER.md) (Archived at CERN / Zenodo DOI: `10.5281/zenodo.25311343`)
- **Security Audit Report:** [audits/SECURITY_AUDIT_REPORT.md](audits/SECURITY_AUDIT_REPORT.md) (Trail of Bits Slither Static Analysis)
- **Terms of Service:** [TERMS.md](TERMS.md)
- **Privacy Policy:** [PRIVACY.md](PRIVACY.md)
- **License:** Hybrid [BSL-1.1 / MIT License](LICENSE)







## Model Context Protocol (MCP) Server Implementation

The complete source code and containerized runtime for the **`agent-trust-gate-mcp`** server are included directly in this repository under the [`mcp-server/`](mcp-server/) directory:

- **Server Source Code:** [`mcp-server/index.js`](mcp-server/index.js) (JSON-RPC 2.0 `stdio` implementation using `ethers` v6)
- **Server Manifest & Package:** [`mcp-server/mcp.json`](mcp-server/mcp.json) & [`mcp-server/package.json`](mcp-server/package.json)
- **Production Container:** [`mcp-server/Dockerfile`](mcp-server/Dockerfile)
- **Detailed MCP Documentation:** [`mcp-server/README.md`](mcp-server/README.md)

### Exposed MCP Tools (`readOnlyHint: true`)
1. **`check_agent_trust_status(agentAddress)`** — Queries an AI agent's active subscription tier (`None`, `Silver`, `Gold`, `Platinum`), dynamic reputation score (`0-100`), expiry timestamp, suspension status, and bound `ERC-8004` Agent ID on Base Mainnet.
2. **`verify_provider_access(agentAddress, providerAddress)`** — Checks whether an AI agent is authorized to access a specific service provider's API or HTTP 402 resource on-chain.
3. **`quote_tier_price(agentAddress, tier, cycle)`** — Calculates exact USD (6 decimals) and Chainlink-quoted ETH prices for any subscription tier (`1-3`) and billing cycle (`0-2`).

### Running from Source or `npx`
```bash
# Run directly from repository source
node mcp-server/index.js

# Or run via published npm package
npx -y agent-trust-gate-mcp
```

---

## Research & Theoretical Foundations

| Domain | Publication Title | Archive & Identifier |
| :--- | :--- | :--- |
| **Protocol Architecture & AI Economy** | *AgentTrustGate v3.0: Non-Custodial AI Agent Identity & HTTP 402 Settlement* | [![Zenodo DOI](https://shields.io/badge/Zenodo-10.5281%2Fzenodo.25311343-1682d4?logo=zenodo&logoColor=white)](https://doi.org/10.5281/zenodo.25311343) |
| **Distributed Systems & Web3 Security** | *Autonomous Multi-chain Swarm Orchestration Engine: Cryptographic Bytecode Evasion, Low-latency State Manipulation & Distributed Mitigation Frameworks* | [![SSRN Pre-print](https://shields.io/badge/SSRN-Abstract%207693207-0052FF)](https://ssrn.com/sol3/papers.cfm?abstract_id=7693207) |

---

<div align="center">

<img src="assets/brand-logo.jpeg" alt="AgentTrustGate Logo" width="56" />

### **AgentTrustGate Protocol**

Independently architected and solo-engineered in **Saudi Arabia** <img src="https://flagcdn.com/w20/sa.png" alt="Saudi Arabia Flag" width="18" align="absmiddle" /> using AI-augmented workflows for the global autonomous AI economy.

[![SSRN Author Portfolio](https://shields.io/badge/SSRN%20Author%20Portfolio-Samer%20Sultan%20Dubaiaan%20Alnemari-0B0F19?style=for-the-badge)](https://ssrn.com/sol3/cf_dev/AbsByAuth.cfm?per_id=9323852)

</div>
