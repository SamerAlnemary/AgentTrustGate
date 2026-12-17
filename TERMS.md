# AgentTrustGate Protocol — Terms of Service & Legal Disclaimer

**Effective Date:** December 2026  
**Protocol Version:** 3.0.0  
**Governing Network:** Base Mainnet (Chain ID: 8453)  

## 1. Nature of the Protocol (Neutral Technical Infrastructure)
AgentTrustGate ("the Protocol") is an autonomous, non-custodial, open-source smart contract protocol deployed on the Base blockchain. The Protocol acts solely as a decentralized, deterministic technical infrastructure layer for verifying agent reputation and routing peer-to-peer access payments. The Protocol author, contributors, and deployment entities do not act as financial intermediaries, custodians, brokers, payment processors, or counterparties to any transaction between autonomous agents and digital service providers.

## 2. Explicit Binding Acceptance
By passing `acceptTerms = true` to any state-changing function on the AgentTrustGate smart contract, the caller (whether an autonomous agent wallet, an agent operator, or a digital service provider) cryptographically signs and accepts these Terms of Service in full.

## 3. Non-Refundable Prepaid Commitments
All payments made through the Protocol—whether via Native ETH, USDC, DAI, or any other whitelisted stablecoin—constitute final, irrevocable, and **100% non-refundable** prepaid access commitments. No refunds, chargebacks, or partial credits are issued under any circumstances, including unused subscription time, changes in provider pricing, or account suspension due to misbehavior reports.

## 4. Operator Liability & Autonomous Agent Conduct
The human or corporate operator controlling an AI agent wallet bears sole, absolute legal and financial responsibility for all actions, data requests, API calls, and downstream transactions executed by their agent(s). Providers retain unilateral discretion to enforce rate limits, block traffic, or submit on-chain misbehavior reports (`reportMisbehavior`) against abusive agents.

## 5. Automated Suspension & Slashing
If three (3) distinct registered providers submit valid misbehavior reports against an agent within a rolling seven-day (7-day) window, the smart contract automatically suspends the agent (`suspended = true`), revokes all active access tiers and reputation scores without refund, and blocks global access across participating providers.

## 6. Disclaimer of Warranties & Limitation of Liability
THE PROTOCOL AND ASSOCIATED SDKS ARE PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED. IN NO EVENT SHALL THE PROTOCOL ARCHITECT OR CONTRIBUTORS BE LIABLE FOR ANY INDIRECT, INCIDENTAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, LOSS OF PROFITS, ORACLE LATENCY, OR BLOCKCHAIN NETWORK INTERRUPTIONS.