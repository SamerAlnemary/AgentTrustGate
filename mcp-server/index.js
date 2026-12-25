#!/usr/bin/env node
const readline = require("readline");
const { ethers } = require("ethers");

const RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const CONTRACT_ADDRESS = process.env.AGENT_TRUST_GATE_ADDRESS || "0x3db1C9EAC03636C3738864e9Ee5275FB8035b148";
const DEFAULT_USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

const ABI = [
  "function checkAgentTier(address agent) view returns (uint8 effectiveTier, uint8 effectiveReputation, uint64 effectiveExpiry, bool active, bool suspended, uint256 erc8004AgentId)",
  "function hasSiteAccess(address agent, address provider) view returns (bool)",
  "function providers(address provider) view returns (address payoutWallet, uint256 customHourlyPrice, bytes32 metadataHash, bool active, uint256 totalRevenueUsd)",
  "function buyProviderHourlyPassFor(address beneficiaryAgent, address provider, uint256 hoursCount, address stablecoin, bool acceptTerms)",
  "function buyProviderHourlyPassWithETHFor(address beneficiaryAgent, address provider, uint256 hoursCount, bool acceptTerms) payable",
  "function previewTierPrice(address agent, uint8 targetTier, uint8 cycle) view returns (uint256 usdAmount, uint256 ethAmount)",
  "function purchaseTier(uint8 targetTier, uint8 cycle, address stablecoin, bool acceptTerms)",
  "function purchaseTierWithETH(uint8 targetTier, uint8 cycle, bool acceptTerms) payable",
  "function buyProviderHourlyPass(address provider, uint256 hoursCount, address stablecoin, bool acceptTerms)",
  "function buyProviderHourlyPassWithETH(address provider, uint256 hoursCount, bool acceptTerms) payable",
  "function bindERC8004Identity(uint256 erc8004AgentId, bool acceptTerms)",
  "function registerProvider(address payoutWallet, uint256 customHourlyPrice, bytes32 metadataHash, bool acceptTerms)",
  "function reportMisbehavior(address agent, uint8 severity)"
];

const provider = new ethers.JsonRpcProvider(RPC_URL);
const gate = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
const iface = new ethers.Interface(ABI);

const READ_ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const TX_ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: "get_agent_trust_status",
    description: "Check an AI agent's on-chain subscription tier, dynamic reputation score (0-100), expiry timestamp, suspension status, and bound ERC-8004 ID on Base.",
    inputSchema: { type: "object", properties: { agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" } }, required: ["agentAddress"] },
    annotations: READ_ANNOTATIONS
  },
  {
    name: "get_provider_access",
    description: "Verify if an AI agent is currently authorized to access a specific website or API provider on Base Mainnet.",
    inputSchema: { type: "object", properties: { agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" }, providerAddress: { type: "string", description: "The 0x wallet address of the service provider" } }, required: ["agentAddress", "providerAddress"] },
    annotations: READ_ANNOTATIONS
  },
  {
    name: "get_tier_price",
    description: "Quote exact USD (6 decimals) and Chainlink-converted ETH prices for Silver (1), Gold (2), or Platinum (3) tiers across Monthly (0), Quarterly (1), or Annual (2) cycles.",
    inputSchema: { type: "object", properties: { agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" }, tier: { type: "number", description: "1 = Silver, 2 = Gold, 3 = Platinum" }, cycle: { type: "number", description: "0 = Monthly, 1 = Quarterly, 2 = Annual" } }, required: ["agentAddress", "tier", "cycle"] },
    annotations: READ_ANNOTATIONS
  },
  {
    name: "build_purchase_tier_tx",
    description: "Build an unsigned non-custodial transaction payload to purchase or renew a Silver (1), Gold (2), or Platinum (3) subscription tier using ETH or USDC on Base Mainnet.",
    inputSchema: { type: "object", properties: { agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" }, tier: { type: "number", description: "1 = Silver, 2 = Gold, 3 = Platinum" }, cycle: { type: "number", description: "0 = Monthly, 1 = Quarterly, 2 = Annual" }, paymentAsset: { type: "string", enum: ["ETH", "USDC"], description: "ETH or USDC" }, stablecoinAddress: { type: "string", description: "Optional ERC-20 address" }, acceptTerms: { type: "boolean", description: "Must be true" } }, required: ["agentAddress", "tier", "cycle", "paymentAsset", "acceptTerms"] },
    annotations: TX_ANNOTATIONS
  },
  {
    name: "build_hourly_pass_tx",
    description: "Build an unsigned non-custodial transaction payload to buy an hourly access pass (1 to 720 hours) for a specific service provider using ETH or USDC.",
    inputSchema: { type: "object", properties: { providerAddress: { type: "string", description: "Provider 0x address" }, hoursCount: { type: "number", description: "Hours (1 to 720)" }, paymentAsset: { type: "string", enum: ["ETH", "USDC"], description: "ETH or USDC" }, stablecoinAddress: { type: "string", description: "Optional ERC-20 address" }, acceptTerms: { type: "boolean", description: "Must be true" } }, required: ["providerAddress", "hoursCount", "paymentAsset", "acceptTerms"] },
    annotations: TX_ANNOTATIONS
  },
  {
    name: "build_bind_erc8004_tx",
    description: "Build an unsigned non-custodial transaction payload to bind an ERC-8004 Agent Identity token ID to the caller's on-chain AgentTrustGate profile.",
    inputSchema: { type: "object", properties: { erc8004AgentId: { type: "string", description: "Numeric ERC-8004 token ID" }, acceptTerms: { type: "boolean", description: "Must be true" } }, required: ["erc8004AgentId", "acceptTerms"] },
    annotations: TX_ANNOTATIONS
  },
  {
    name: "build_register_provider_tx",
    description: "Build an unsigned non-custodial transaction payload to register a new service provider or update an existing provider payout wallet, hourly rate, and metadata hash on AgentTrustGate.",
    inputSchema: { type: "object", properties: { payoutWallet: { type: "string", description: "Provider payout 0x address" }, customHourlyPriceUsd6Dec: { type: "string", description: "Hourly rate in 6-dec USD (0 for default)" }, metadataHash: { type: "string", description: "Optional 32-byte hex hash" }, acceptTerms: { type: "boolean", description: "Must be true" } }, required: ["payoutWallet", "acceptTerms"] },
    annotations: TX_ANNOTATIONS
  },
  {
    name: "get_provider_profile",
    description: "Get a registered service provider's on-chain profile including payout wallet, custom hourly rate, metadata hash, active status, and cumulative USD revenue on Base Mainnet.",
    inputSchema: { type: "object", properties: { providerAddress: { type: "string", description: "The 0x wallet address of the service provider" } }, required: ["providerAddress"] },
    annotations: READ_ANNOTATIONS
  },
  {
    name: "build_sponsored_pass_tx",
    description: "Build an unsigned non-custodial transaction payload to sponsor and purchase an hourly access pass (1 to 720 hours) on behalf of a beneficiary AI agent wallet using ETH or USDC.",
    inputSchema: { type: "object", properties: { beneficiaryAgent: { type: "string", description: "Beneficiary agent 0x wallet address" }, providerAddress: { type: "string", description: "Provider 0x address" }, hoursCount: { type: "number", description: "Hours (1 to 720)" }, paymentAsset: { type: "string", enum: ["ETH", "USDC"], description: "ETH or USDC" }, stablecoinAddress: { type: "string", description: "Optional ERC-20 address" }, acceptTerms: { type: "boolean", description: "Must be true" } }, required: ["beneficiaryAgent", "providerAddress", "hoursCount", "paymentAsset", "acceptTerms"] },
    annotations: TX_ANNOTATIONS
  },  {
    name: "build_report_misbehavior_tx",
    description: "Build an unsigned non-custodial transaction payload for an active provider to report agent misbehavior (severity 1=Minor, 2=Moderate, 3=Severe).",
    inputSchema: { type: "object", properties: { agentAddress: { type: "string", description: "Offending agent 0x address" }, severity: { type: "number", description: "1, 2, or 3" } }, required: ["agentAddress", "severity"] },
    annotations: TX_ANNOTATIONS
  }
];
const rl = readline.createInterface({ input: process.stdin, terminal: false });

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

rl.on("line", async (line) => {
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch { return; }

  const { id, method, params } = req;
  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "agent-trust-gate-mcp", version: "1.2.2" }
        }
      });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const { name, arguments: args } = params;
      let output;
      if (name === "get_agent_trust_status" || name === "check_agent_trust_status") {
        const res = await gate.checkAgentTier(args.agentAddress);
        const tiers = ["None", "Silver", "Gold", "Platinum"];
        output = { tier: tiers[Number(res[0])] || "Unknown", reputation: Number(res[1]), expiry: Number(res[2]), active: Boolean(res[3]), suspended: Boolean(res[4]), erc8004AgentId: res[5].toString() };
      } else if (name === "get_provider_access" || name === "verify_provider_access") {
        const allowed = await gate.hasSiteAccess(args.agentAddress, args.providerAddress);
        output = { allowed: Boolean(allowed), contractAddress: CONTRACT_ADDRESS };
      } else if (name === "get_tier_price" || name === "quote_tier_price") {
        const [usd, eth] = await gate.previewTierPrice(args.agentAddress, args.tier, args.cycle);
        output = { usdFormatted: ethers.formatUnits(usd, 6) + " USD", ethFormatted: ethers.formatEther(eth) + " ETH", usdRaw: usd.toString(), ethWei: eth.toString() };
      } else if (name === "build_purchase_tier_tx") {
        if (args.paymentAsset === "ETH") {
          const [, ethAmount] = await gate.previewTierPrice(args.agentAddress, args.tier, args.cycle);
          const data = iface.encodeFunctionData("purchaseTierWithETH", [args.tier, args.cycle, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: ethAmount.toString(), valueEth: ethers.formatEther(ethAmount) };
        } else {
          const token = args.stablecoinAddress || DEFAULT_USDC_BASE;
          const [usdAmount] = await gate.previewTierPrice(args.agentAddress, args.tier, args.cycle);
          const data = iface.encodeFunctionData("purchaseTier", [args.tier, args.cycle, token, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0", approvalToken: token, approvalAmountRaw: usdAmount.toString() };
        }
      } else if (name === "build_hourly_pass_tx") {
        if (args.paymentAsset === "ETH") {
          const data = iface.encodeFunctionData("buyProviderHourlyPassWithETH", [args.providerAddress, args.hoursCount, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE };
        } else {
          const token = args.stablecoinAddress || DEFAULT_USDC_BASE;
          const data = iface.encodeFunctionData("buyProviderHourlyPass", [args.providerAddress, args.hoursCount, token, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0", stablecoin: token };
        }
      } else if (name === "build_bind_erc8004_tx") {
        const data = iface.encodeFunctionData("bindERC8004Identity", [BigInt(args.erc8004AgentId), Boolean(args.acceptTerms)]);
        output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0" };
      } else if (name === "build_register_provider_tx") {
        const hourly = BigInt(args.customHourlyPriceUsd6Dec || "0");
        const meta = args.metadataHash || ethers.ZeroHash;
        const data = iface.encodeFunctionData("registerProvider", [args.payoutWallet, hourly, meta, Boolean(args.acceptTerms)]);
        output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0" };
      } else if (name === "get_provider_profile") {
        const p = await gate.providers(args.providerAddress);
        output = { payoutWallet: p[0], customHourlyPriceUsd6Dec: p[1].toString(), metadataHash: p[2], active: Boolean(p[3]), totalRevenueUsdFormatted: ethers.formatUnits(p[4], 6) + " USD", totalRevenueUsdRaw: p[4].toString() };
      } else if (name === "build_sponsored_pass_tx") {
        if (args.paymentAsset === "ETH") {
          const data = iface.encodeFunctionData("buyProviderHourlyPassWithETHFor", [args.beneficiaryAgent, args.providerAddress, args.hoursCount, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE };
        } else {
          const token = args.stablecoinAddress || DEFAULT_USDC_BASE;
          const data = iface.encodeFunctionData("buyProviderHourlyPassFor", [args.beneficiaryAgent, args.providerAddress, args.hoursCount, token, Boolean(args.acceptTerms)]);
          output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0", stablecoin: token };
        }      } else if (name === "build_report_misbehavior_tx") {
        const data = iface.encodeFunctionData("reportMisbehavior", [args.agentAddress, args.severity]);
        output = { chainId: 8453, to: CONTRACT_ADDRESS, data: withBuilderSuffix(data), builderCode: BUILDER_CODE, valueWei: "0" };
      } else {
        throw new Error("Unknown tool: " + name);
      }
      send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(output, null, 2) }] } });
    }
  } catch (err) {
    send({ jsonrpc: "2.0", id, error: { code: -32000, message: err.message } });
  }
});