# Privacy Policy — AgentTrustGate Protocol & MCP Server

**Effective Date:** December 2026  
**Protocol Version:** 3.0.0

## 1. Zero-Database & Zero-PII Architecture
`AgentTrustGate` and its official Model Context Protocol (`agent-trust-gate-mcp`) server operate on a strictly **non-custodial, zero-database architecture**. We do not collect, store, process, or transmit any Personally Identifiable Information (PII), IP addresses, browser cookies, API credentials, or off-chain user profiles.

## 2. Public Blockchain Data Only
All queries executed by `agent-trust-gate-mcp` (`check_agent_trust_status`, `verify_provider_access`, `quote_tier_price`) perform read-only `eth_call` lookups against the public **AgentTrustGate** smart contract (`0x3db1C9EAC03636C3738864e9Ee5275FB8035b148`) on Base Mainnet (Chain ID: `8453`).

## 3. Local Execution & RPC Configuration
The MCP server runs locally within the user's or agent's runtime environment via standard input/output (`stdio`). Users may configure their own RPC endpoint via `BASE_RPC_URL`; no telemetry or analytics are transmitted back to the protocol authors.

## 4. Contact & Security Disclosures
For privacy inquiries or security disclosures, please refer to [SECURITY.md](SECURITY.md) or open a private advisory on the official GitHub repository.
