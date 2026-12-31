<div align="center">

﻿<h1>AgentTrustGate v3.0</h1>

[![DOI](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25311343-blue)](https://doi.org/10.5281/zenodo.25311343) [![M8ven Score](https://m8ven.ai/badge/mcp/sameralnemary/agenttrustgate)](https://m8ven.ai/mcp/sameralnemary/agenttrustgate?s=readme) [![agent-trust-gate-mcp MCP server - quality and maintenance score on Glama](https://glama.ai/mcp/servers/SamerAlnemary/AgentTrustGate/badges/score.svg)](https://glama.ai/mcp/servers/SamerAlnemary/AgentTrustGate)<br/>
[![npm SDK Downloads](https://img.shields.io/npm/dt/agent-trust-gate-sdk?label=npm%20SDK&color=cb3837)](https://npmjs.com/package/agent-trust-gate-sdk) [![npm MCP Downloads](https://img.shields.io/npm/dt/agent-trust-gate-mcp?label=npm%20MCP&color=cb3837)](https://npmjs.com/package/agent-trust-gate-mcp) [![PyPI Downloads](https://img.shields.io/pypi/dm/agent-trust-gate?label=PyPI&color=3775a9)](https://pypi.org/project/agent-trust-gate)

**Autonomous, Non-Custodial On-Chain AI Agent Identity Enhancement, Dynamic Reputation Engine, and Multi-Asset HTTP 402 Access Protocol on Base.**

`AgentTrustGate` enables websites, APIs, media endpoints, and AI micro-services to monetize and rate-limit autonomous AI agent traffic with zero backend databases, zero custody risk, and instant multi-asset settlement.

[Base Mainnet](#base-mainnet) · [Live Ecosystem Service](#live-ecosystem) · [Quick Integration](#quick-integration) · [Security Audits](#security-audits) · [SDK Guardrails](#sdk-guardrails) · [Testing](#testing) · [Documentation & Citation](#documentation-citation)

</div>

---

<a name="base-mainnet"></a>
## 🌐 Official Base Mainnet Deployment (Verified)

| Parameter / Asset | Identifier / Contract Address | Verification & Role |
| :--- | :--- | :--- |
| **Target Network** | Base Mainnet (Chain ID: `8453`) | Production L2 Settlement Layer |
| **Base Builder Code (ERC-8021)** | `bc_zv6ukcfq` |
| **Core Protocol Contract** | `0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B` | Exact-Match Verified Source & ABI |
| **💎 Native ETH** | `0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70` | Dynamic Chainlink ETH/USD Oracle Feed |
| **💵 USDC (Circle)** | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | Native 6-Decimal Stablecoin Settlement |
| **🪙 DAI (Decentralized)** | `0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb` | Decentralized 18-Decimal Stablecoin |

[![View on BaseScan](https://img.shields.io/badge/BaseScan-Verified_Contract-0052FF?style=for-the-badge&logo=ethereum&logoColor=white)](https://basescan.org/address/0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B#code) [![SolidityScan Score](https://img.shields.io/badge/SolidityScan-89.35%2F100_GREAT_(0_Crit%2F0_High)-10B981?style=for-the-badge)](https://basescan.org/address/0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B#cards) [![Base Mainnet](https://img.shields.io/badge/Network-Base_Mainnet_(8453)-0B0F19?style=for-the-badge)](https://basescan.org/address/0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B)

<a name="live-ecosystem"></a>
## 🌐 Live Ecosystem Reference Service (Production on Base Mainnet)

**AgentSafeReader** is the flagship first-party commercial Web-to-Markdown API built atop **AgentTrustGate v3.0**, demonstrating zero-database edge verification, mandatory `ERC-8004` identity gating, SHA-256 content attestation, and deterministic hourly circuit breakers against indirect prompt injection and runaway agent loops.

| Parameter | Specification |
| :--- | :--- |
| **Service Name** | **AgentSafeReader** (Fast Web-to-Markdown API & Anti-Injection Firewall) |
| **Live Edge Gateway** | `https://agent-safe-reader.agenttrustgate.workers.dev` |
| **Registered Provider Wallet** | `0x30CF47b2EEb47721D5cCD11e75cFd86E9BE3935A` |
| **Settlement Model** | Multi-Asset Non-Custodial (**ETH / USDC / DAI** — `$0.00 USD/hr` base rate, 5-page free trial) |
| **Public Interfaces & OpenAPI** | [SamerAlnemary/AgentSafeReader](https://github.com/SamerAlnemary/AgentSafeReader) |

```bash
# Test the live Web-to-Markdown gateway (5 free trial pages, no wallet required):
curl -i "https://agent-safe-reader.agenttrustgate.workers.dev/read?url=https://example.org"
```

---

<a name="quick-integration"></a>
## ⚡ Quick Integration for Providers & AI Agents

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
  contractAddress: "0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B",
  providerAddress: "YOUR_PROVIDER_WALLET_ADDRESS"
});

app.use("/api/data", gate.expressMiddleware());
```

### 2. Python Zero-Dependency Client

```bash
pip install agent-trust-gate
# Optional AI agent framework adapters (LangChain, CrewAI, AutoGen, OpenAI):
pip install "agent-trust-gate[all]"
```

```python
from agent_trust_gate import AgentTrustGateClient

gate = AgentTrustGateClient(
    contract_address="0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B",
    provider_address="YOUR_PROVIDER_WALLET_ADDRESS"
)

if not gate.has_site_access(agent_wallet_address):
    pass  # Return HTTP 402 Payment Required
```

### AI Agent Framework Integrations (LangChain, CrewAI, AutoGen, OpenAI)

```python
from agent_trust_gate import (
    get_langchain_tools,
    get_crewai_tools,
    get_autogen_functions,
    get_openai_tool_schemas,
)

langchain_tools = get_langchain_tools()
crewai_tools = get_crewai_tools()
autogen_funcs = get_autogen_functions()
openai_schemas = get_openai_tool_schemas()
```

### 3. AI Agent MCP Server (Model Context Protocol)

```bash
npx agent-trust-gate-mcp
```

## 🏗️ Protocol Architecture & Visual Diagrams

### 1. System Overview & HTTP 402 Security Gate

![AgentTrustGate v3.0 Architecture](assets/architecture-overview.jpeg)

> **Architectural Summary:** Incoming traffic from autonomous LLM agents, MCP servers, and enterprise fleets passes through a zero-database `HTTP 402` security gate verified against Base Mainnet (`0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B`), routing **70%** of provider pass fees directly to publishers and **30%** to the protocol treasury with zero fund custody.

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

> **Plug-and-Play Integration:** Production-ready packages across **NPM** (`agenttrustgate`), **PyPI** (`agent-trust-gate`), and a native **Model Context Protocol** server (`agent-trust-gate-mcp`) enabling autonomous AI agent self-verification.

### 6. Multi-Framework AI Agent Orchestration (LangChain, CrewAI, AutoGen & OpenAI)

![Multi-Framework Integration Architecture](assets/framework-integrations.jpeg)

> **Multi-Framework Orchestration:** Autonomous agents built with **LangChain**, **CrewAI**, **AutoGen**, and **OpenAI Agents SDK** connect natively via zero-dependency Python adapters (`agent-trust-gate`) or the unified **MCP Server** (`agent-trust-gate-mcp`) for deterministic `HTTP 402` verification and zero-gas on-chain settlement on Base Mainnet.

<a name="security-audits"></a>
## 🛡️ Security Audits & Protocol Verification

| Verification Layer | Tool / Standard | Empirical Result | Status |
| :--- | :--- | :--- | :---: |
| **Static Smart Contract Analysis** | Slither Security Analyzer | 0 Critical / 0 High Vulnerabilities | **PASSED** |
| **Automated Vulnerability Audit** | SolidityScan Production Audit | **89.35 / 100** (Great Security Rating) | **PASSED** |
| **Live Mainnet Deployment** | Base L2 (`0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B`) | Verified Source & Active Chainlink Oracle | **VERIFIED** |
| **First-Party Commercial Service** | [AgentSafeReader](https://github.com/SamerAlnemary/AgentSafeReader) | 6/6 OWASP, Chaos & Concurrency Gates | **PRODUCTION** |

---

<a name="documentation-citation"></a>
## 📜 Documentation, Security & Licensing

| Document | File / Reference | Verification & Scope |
| :--- | :--- | :--- |
| **Technical Whitepaper** | [WHITEPAPER.md](WHITEPAPER.md) | Archived at CERN / Zenodo (10.5281/zenodo.25311343) |
| **Automated Security Analysis Report** | [audits/SECURITY_AUDIT_REPORT.md](audits/SECURITY_AUDIT_REPORT.md) | Automated Slither Static Analysis & Foundry Invariant Suite (0 Crit / 0 High; pre-external audit) |
| **Terms of Service** | [TERMS.md](TERMS.md) | Non-custodial & non-refundable protocol usage terms |
| **Privacy Policy** | [PRIVACY.md](PRIVACY.md) | Zero-database, zero-PII on-chain verification policy |
| **Software License** | [LICENSE](LICENSE) | Hybrid BSL-1.1 / MIT Open-Source License |

### EIP-191 Wallet Signature Specification (`verifySignedRequest` / `expressMiddleware`)

Every authenticated HTTP request from an AI agent wallet must include four headers (`X-Agent-Address`, `X-Agent-Signature`, `X-Agent-Timestamp`, and a mandatory single-use `X-Agent-Nonce`) signing the exact newline-delimited EIP-191 message bound to `ChainId` (`8453`) and the service `Provider` address:

```text
AgentTrustGate Auth
ChainId: 8453
Provider: <lowercase_provider_address>
Agent: <lowercase_agent_address>
Timestamp: <unix_timestamp_ms>
Nonce: <unique_random_nonce>
Method: <HTTP_METHOD>
Path: <REQUEST_PATHNAME_WITHOUT_QUERY_STRING>
```

#### Complete Node.js Signing Example (`ethers` v6)
```javascript
import crypto from "node:crypto";
import { ethers } from "ethers";
import { AgentTrustGateSDK } from "agent-trust-gate-sdk";

const wallet = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY);
const providerAddress = "0x30CF47b2EEb47721D5cCD11e75cFd86E9BE3935A";
const timestamp = Date.now().toString();
const nonce = crypto.randomUUID();

const message = AgentTrustGateSDK.buildAuthMessage({
  agentAddress: wallet.address,
  providerAddress,
  chainId: 8453,
  timestamp,
  nonce,
  method: "GET",
  path: "/v1/read"
});

const signature = await wallet.signMessage(message);
// Send headers: X-Agent-Address, X-Agent-Signature, X-Agent-Timestamp, X-Agent-Nonce
```

## ⚙️ Model Context Protocol (MCP) Server Implementation

The production source code, container runtime, and package manifests for **agent-trust-gate-mcp (v1.2.0)** are maintained directly inside [mcp-server/](mcp-server/):

| Component | Repository Path | Specification |
| :--- | :--- | :--- |
| **Core Runtime** | [mcp-server/index.js](mcp-server/index.js) | 10 MCP tools (4 read-only verification queries & 6 unsigned non-custodial transaction builders) over JSON-RPC 2.0 stdio powered by ethers v6 |
| **Package & Manifest** | [mcp-server/package.json](mcp-server/package.json) & [mcp.json](mcp-server/mcp.json) | Published on npm (agent-trust-gate-mcp) with standard MCP schema |
| **Cloud Container** | [mcp-server/Dockerfile](mcp-server/Dockerfile) | Alpine Node 20 non-root container verified on Glama (A A B) |
| **Server Guide** | [mcp-server/README.md](mcp-server/README.md) | Client configuration for Claude Desktop, Cursor, and Windsurf |

### 🛠️ Complete Agent Lifecycle Tools (8 Tools — 100% Non-Custodial)

| Tool Name | Mode | On-Chain Capability |
| :--- | :--- | :--- |
| **get_agent_trust_status** | Read | Queries active tier (Silver/Gold/Platinum), reputation (0-100), expiry, and ERC-8004 ID |
| **get_provider_access** | Read | Verifies whether an agent holds active site/API access for a specific provider |
| **get_tier_price** | Read | Calculates real-time USD (6-dec) and Chainlink-quoted ETH prices across billing cycles |
| **build_purchase_tier_tx** | Tx Builder | Builds unsigned ETH or USDC transaction payload to purchase or renew a tier |
| **build_hourly_pass_tx** | Tx Builder | Builds unsigned ETH or USDC transaction payload for hourly access (1-720 hrs) |
| **build_bind_erc8004_tx** | Tx Builder | Builds unsigned transaction payload to bind an ERC-8004 Agent NFT identity |
| **build_register_provider_tx** | Tx Builder | Builds unsigned transaction payload to register a service provider and hourly rate |
| **build_report_misbehavior_tx** | Tx Builder | Builds unsigned transaction payload for providers to report agent misbehavior |

---

<a name="sdk-guardrails"></a>
## 🛡️ SDK Runtime Guardrails & Telemetry (v3.1)

Both the **Node.js SDK** (`sdk/index.js`) and **Zero-Dependency Python SDK** (`sdk-python/agent_trust_gate`) include built-in runtime enforcement and observability layers:

* **KYA-Based Capability Tiers:** Dynamically enforces spending caps and batching privileges based on live on-chain reputation (`0–40`: Read-Only, `41–70`: Capped Per-Minute Spend, `71–100`: High-Limit & Batched Execution).
* **Unified Agent Telemetry Timeline:** Emits structured audit events binding `agentAddress`, `erc8004AgentId`, privacy-preserving `SHA-256` prompt hashes, tool chains, live USD/ETH costs, and KYA reputation deltas.
* **Velocity Circuit Breaker (Kill-Switch):** Automatically revokes spending authorization if an agent's reputation drops sharply (default: `>= 15` points within `10` minutes).

---

<a name="testing"></a>
## 🧪 Testing & Verification

The protocol includes dual test suites covering smart contract settlement, fuzzing, non-custodial invariants, and SDK runtime guardrails:

```bash
# Run Hardhat contract & SDK test suites (8 tests)
npx hardhat test

# Run Foundry unit, fuzz, and invariant test suites (9 tests)
forge install foundry-rs/forge-std --no-commit
forge test -vv
```

### ? Zero-Setup Sandbox & Starter Gateways

* **60-Second Sandbox Mode:** Simulate HTTP 402 challenges, Chainlink ETH/USD quoting, and KYA velocity kill-switches without funding a wallet:
  ```bash
  npm run sandbox
  ```
* **Ready-to-Clone Reference Gateways:** Starter templates with HTTP 402 middleware and prompt-injection circuit breakers are available in [`templates/express-gateway`](templates/express-gateway) (Node.js) and [`templates/fastapi-gateway`](templates/fastapi-gateway) (Python).

---

## 🔬 Research & Theoretical Foundations

| Domain | Publication Title | Archive & Identifier |
| :--- | :--- | :--- |
| **Protocol Architecture & AI Economy** | *AgentTrustGate v3.0: Non-Custodial AI Agent Identity & HTTP 402 Settlement* | [![Zenodo DOI](https://shields.io/badge/Zenodo-10.5281%2Fzenodo.25311343-1682d4?logo=zenodo&logoColor=white)](https://doi.org/10.5281/zenodo.25311343) |
| **Distributed Systems & Web3 Security** | *Autonomous Multi-chain Swarm Orchestration Engine: Cryptographic Bytecode Evasion, Low-latency State Manipulation & Distributed Mitigation Frameworks* | [![SSRN Pre-print](https://shields.io/badge/SSRN-Abstract%207693207-0052FF)](https://ssrn.com/abstract=7693207) |

---

<div align="center">

<img src="assets/AgentTrustGate-Protocol.jpeg" alt="AgentTrustGate Logo" width="64" />

### **AgentTrustGate Protocol**

**Architected & Solo-Engineered in Saudi Arabia** <img src="assets/sa-flag.png" alt="Saudi Arabia" width="22" align="absmiddle" />  
*AI-Augmented Autonomous Infrastructure for the Global Agentic Economy*

<br/>

[![SSRN Author Portfolio](https://shields.io/badge/SSRN-Author_Portfolio-0B0F19?style=for-the-badge)](https://ssrn.com/author=9323852)

**Samer Sultan Dubaiaan Alnemari**

</div>






---

## Verified Base Mainnet End-to-End Proof

- **Test Agent Wallet:** `0x409a196Ca2B1b4db77973A58A5aA4626E1b99bD6`
- **ERC-8004 Identity Mint (ID #1244484):** [View on BaseScan](https://basescan.org/tx/0x25005fa463e59a94487119a08380d231434c82d616a70b6a8ebb98cf14820090)
- **USDC Approval ($1.00):** [View on BaseScan](https://basescan.org/tx/0xe00beb1326d0ab177fd692570eb04173c7c11c3a3f25743253dd092e1598c0c1)
- **Hourly Access Pass Settlement ($1.00 USDC):** [View on BaseScan](https://basescan.org/tx/0x039bc9e96c2c4d34f40305bc90d087711ce462f0fbe937e911faa2e168dbd055)
- **Authenticated `GET /read` Result:** `HTTP 200 OK` | `X-Agent-Safety: Hidden-Layer-Sanitized`

> **Availability:** Pay-per-hour access passes are currently live on Base Mainnet. Long-term subscription tiers will be rolled out in an upcoming release.
