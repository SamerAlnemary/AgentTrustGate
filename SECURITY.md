# Security Policy

## Supported Versions
Only the latest verified Base Mainnet deployment (`v3.0.x`) and associated official SDKs (`agent-trust-gate-sdk`, `agent-trust-gate`, `agent-trust-gate-mcp`) are actively supported.

## Architectural Security Guarantees
- **100% Non-Custodial:** The AgentTrustGate smart contract holds zero user deposits, refundable bonds, or escrowed balances. All settlements execute atomically within the transaction frame.
- **Standardized Primitives:** Built using OpenZeppelin Contracts v5.x (`Ownable2Step`, `ReentrancyGuard`, `Pausable`, `SafeERC20`, `Address.sendValue`).
- **Oracle Staleness Guards:** Chainlink ETH/USD price feeds are strictly bounded by a configurable `maxOracleStaleness` window.

## Reporting a Vulnerability
If you discover a potential vulnerability in the smart contract, Python/Node.js SDKs, or MCP server, please report it privately via GitHub Security Advisories on the official repository rather than opening a public issue.
## Static Analysis & Audit Report
A full Trail of Bits Slither static analysis and verification report is published at [audits/SECURITY_AUDIT_REPORT.md](audits/SECURITY_AUDIT_REPORT.md).
