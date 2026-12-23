# AgentTrustGate: A Sovereign, Multi-Asset, Non-Custodial Identity Enhancement, Dynamic Reputation, and HTTP 402 Access Protocol for the Machine Economy

**Document Version:** 2.0.0 (Institutional Production Specification)    
**Archival DOI (Zenodo / CERN):** `10.5281/zenodo.25311343` (https://doi.org/10.5281/zenodo.25311343)
**Author & Lead Protocol Architect:** Samer Alnemari (@SamerAlnemary)  
**Settlement Layer:** Base Mainnet (Ethereum Layer 2, Chain ID: `8453`)  
**Supported Settlement Assets:** Native `ETH` (via Chainlink Price Feeds) & Multi-Stablecoin (`USDC`, `DAI`, `USDS`)  

---

## Executive Abstract

The rapid transition of internet traffic from human browsers to autonomous artificial intelligence agents has created an acute economic asymmetry. Autonomous agents consume editorial content, query live APIs, retrieve media assets, and invoke micro-services at machine speed, yet digital publishers and infrastructure operators lack a frictionless mechanism to monetize this traffic. Simultaneously, autonomous agents face pervasive IP blocking, rate-limiting, and prohibitive transaction fees when attempting to pay per request over legacy payment rails.

**AgentTrustGate** resolves this structural bottleneck by establishing an autonomous, 100% non-custodial, zero-database smart contract protocol on Base. By combining optional `ERC-8004` identity binding, a bounded dynamic reputation engine (`0..100`), multi-asset settlement (`Native ETH` + decentralized/centralized stablecoins), and a plug-and-play `HTTP 402` verification middleware, AgentTrustGate aligns the economic incentives of publishers, independent AI developers, and enterprise agent fleets.

---

## 1. Strategic Value Proposition Across Ecosystem Participants

Rather than imposing friction, AgentTrustGate unlocks measurable economic surplus for every participant in the machine-to-machine (M2M) value chain:

### 1.1 For Digital Publishers, APIs & Media Platforms ("Machine-AdSense")
Traditional web monetization relies on human ad impressions. As AI agents summarize content and extract API data directly without rendering advertisements, human ad revenue erodes while server bandwidth costs rise.
- **Zero-Effort New Revenue Stream:** By integrating a two-line open-source middleware (`Node.js` or `Python`), providers convert uncompensated bot traffic into instant, automated USDC/ETH revenue (`70%` direct payout per hourly pass) without intrusive ads, cookies, or user-tracking compromises.
- **Immediate Sybil & Spam Immunity:** Providers gain free, zero-gas protection against unverified scrapers while welcoming pre-vetted, high-reputation commercial agents (`Silver`, `Gold`, `Platinum`).

### 1.2 For Independent AI Agent Developers (Gas & Friction Arbitrage)
In pay-per-click micropayment protocols, an active agent executing hundreds of daily queries incurs repetitive transaction signing overhead, cumulative gas fees, and frequent `HTTP 403/429` blocks.
- **Operational Cost Reduction:** A single prepaid global pass eliminates repetitive transaction overhead across all participating platforms.
- **Verifiable On-Chain Credibility:** Maintaining an active pass builds a portable `0..100` reputation score that unlocks priority routing and bypasses anti-bot throttles across sensitive commercial endpoints.

### 1.3 For Enterprise AI Fleets (Institutional Sovereignty & Instant Trust)
Enterprises deploying fleets of specialized agents (for trading, research, procurement, or customer operations) cannot afford weeks of cold-start trust building for every newly spawned agent instance.
- **Instant Reputation Inheritance:** Under the `Platinum` Fleet tier, a master enterprise account delegates its verified institutional status and peak reputation score (`max(R_master, R_member)`) to up to `10` active agent seats (`12` seats during the 60-day launch window), enabling immediate deployment at scale.

---

## 2. Sovereign Multi-Asset & Non-Custodial Architecture

1. **Multi-Asset Payment Sovereignty (Anti-Censorship Design):**
   To eliminate single-issuer dependency, AgentTrustGate accepts both **Native `ETH`** (converted dynamically at execution time via Chainlink's decentralized `ETH/USD` Price Feed on Base with automatic excess ETH refund) and an extensible whitelist of **multi-decimal stablecoins** (`USDC` at 6 decimals, `DAI`/`USDS` at 18 decimals).
2. **100% Non-Custodial Atomic Settlement:**
   The contract holds zero user deposits, refundable bonds, or escrowed balances. All payments settle atomically inside the transaction frame directly to provider payout wallets (`70%`) and the protocol treasury (`30%` on hourly passes; `100%` on global tiers).
3. **Zero-Database On-Chain State:**
   All identity bindings, tier expirations, reputation scores, renewal streaks, and fleet mappings reside in packed EVM storage, enabling zero-gas `eth_call` verification (`checkAgentTier`, `hasSiteAccess`) with sub-millisecond cached response times.
---

## 3. Institutional Pricing Schedule & Settlement Mathematics

All base prices are denominated in USD (`6 decimals`, `1,000,000 = $1.00`) and settled either in exact token equivalents or real-time Chainlink-quoted `ETH`. All payments are final, non-refundable prepaid commitments.

| Tier / Access Product | Standard Official Price | Billing Cadence & Duration | Temporary Launch Incentive (Strictly Bounded) | Revenue Routing |
| :--- | :--- | :--- | :--- | :--- |
| **Provider Hourly Pass** | `$0.25` (`250,000`) or custom provider rate | `1 hour` (`3,600s`) per unit (up to `720h`) | None | `70%` Provider / `30%` Treasury |
| **Silver Pass (Global)** | `$49.00` / month (`49,000,000`) | Monthly (`30d`), Quarterly (`90d` @ `$125.00`), Annual (`365d` @ `$470.00`) | `20%` off (`$39.20`) for agent's **first monthly cycle only** (`MAX_PROMO_CYCLES = 1`) | `100%` Treasury |
| **Gold Verified (Global)** | `$129.00` / month (`129,000,000`) | Monthly (`30d`), Quarterly (`90d` @ `$329.00`), Annual (`365d` @ `$1,238.00`) | `15%` off (`$109.65`) for agent's **first monthly cycle only** (`MAX_PROMO_CYCLES = 1`) | `100%` Treasury |
| **Platinum Enterprise Fleet** | `$449.00` / month (`449,000,000`) | Monthly (`30d`, `10` seats) or Annual (`365d` @ `$4,310.00`) | `+2` bonus seats (`12` seats total) during first `60 days` from launch only | `100%` Treasury |

### 3.1 Oracle Conversion & Dust-Free Splitting
When paying with Native `ETH`, required Wei $W$ for USD price $U$ (6 decimals) is computed deterministically using Chainlink `latestRoundData()` price $P$ (with staleness guard $\Delta t \le 3\text{ hours}$):

$$W = \left\lfloor \frac{U \times 10^{18} \times 10^{d_{\text{oracle}}}}{P \times 10^6} \right\rfloor$$

For provider hourly passes, integer splitting guarantees $S_{\text{provider}} + S_{\text{treasury}} \equiv T_{\text{total}}$ with zero residual dust left in contract storage.

---

## 4. Dynamic Reputation Engine & Automated Behavioral Slashing

Reputation $R \in [0, 100]$ quantifies agent reliability on-chain:
- **Activation & Optional ERC-8004 Boost:** Initial tier activation sets $R_0 = 50$. Binding a verified `ERC-8004` NFT via `bindERC8004Identity` adds **`+10` reputation points**.
- **Prepaid Commitment Multipliers:** Quarterly purchases award **`+10` points**; Annual purchases award **`+25` points**.
- **Renewal Discipline:**
  - Early renewal ($\ge 48\text{h}$ before expiry): **`+5` points** & streak increment.
  - On-time renewal ($< 48\text{h}$ before expiry): **`+2` points** & streak increment.
  - Grace overdue ($1\text{ to }3\text{ days}$ late): **`-5` points**.
  - Late penalty ($4\text{ to }14\text{ days}$ late): **`-15` points** & streak reset to `0`.
  - Dormancy decay ($> 15\text{ days}$ expired): Tier resets to `None`, streak resets to `0`, and $R \leftarrow \lfloor R / 2 \rfloor$.
- **Weighted Multi-Provider Slashing:** Each valid report from an active registered provider (`24h` cooldown per provider) deducts `10` points. Reaching **3 distinct provider reports within a rolling 7-day window** automatically sets `suspended = true`, revokes active tier privileges **without refund**, and zeroes reputation.

---

## 5. Security Guarantees & Legal Neutrality

- **Audited Cryptographic Primitives:** Built on **OpenZeppelin Contracts v5.x** (`Ownable2Step`, `ReentrancyGuard`, `Pausable`, `SafeERC20`).
- **Zero-Rug Invariant:** No administrative function can seize user funds because zero third-party funds are custodied by the contract.
- **Explicit On-Chain Terms Binding:** First-time callers must pass `acceptTerms = true`, emitting `TermsAccepted(caller, termsIpfsHash, timestamp)` to establish operator liability for downstream agent conduct.

---

## 6. Normative References & Technical Standards

1. **ERC-8004 (Trustless Agents):** *Ethereum Improvement Proposal for Decentralized AI Agent Discovery and Identity Registries* (`https://ethereum.org`).
2. **HTTP 402 & x402 Protocol:** *RFC 9110 HTTP Semantics (Section 15.5.3 Payment Required) & Machine-to-Machine Micropayment Specification* (`https://x402.org`).
3. **Base Network Architecture:** *OP Stack Optimistic Rollup Execution & Settlement Specifications* (`https://base.org`).
4. **Chainlink Decentralized Price Feeds:** *Base Mainnet ETH/USD AggregatorV3 Specification* (`https://chain.link`).
5. **OpenZeppelin Contracts v5.x:** *Standardized Smart Contract Security Primitives* (`https://openzeppelin.com`).