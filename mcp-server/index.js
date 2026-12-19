#!/usr/bin/env node
const readline = require("readline");
const { ethers } = require("ethers");

const RPC_URL = process.env.BASE_RPC_URL || "https://base.org";
const CONTRACT_ADDRESS = process.env.AGENT_TRUST_GATE_ADDRESS || "0x3db1C9EAC03636C3738864e9Ee5275FB8035b148";

const ABI = [
  "function checkAgentTier(address agent) view returns (uint8 effectiveTier, uint8 effectiveReputation, uint64 effectiveExpiry, bool active, bool suspended, uint256 erc8004AgentId)",
  "function hasSiteAccess(address agent, address provider) view returns (bool)",
  "function previewTierPrice(address agent, uint8 targetTier, uint8 cycle) view returns (uint256 usdAmount, uint256 ethAmount)"
];

const provider = new ethers.JsonRpcProvider(RPC_URL);
const gate = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);

const DEFAULT_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true
};

const TOOLS = [
  {
    name: "check_agent_trust_status",
    description: "Check an AI agent's on-chain tier, reputation score (0-100), expiry, and suspension status on Base.",
    inputSchema: {
      type: "object",
      properties: {
        agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" }
      },
      required: ["agentAddress"]
    },
    annotations: DEFAULT_ANNOTATIONS
  },
  {
    name: "verify_provider_access",
    description: "Verify if an AI agent is authorized to access a specific website/API provider on Base.",
    inputSchema: {
      type: "object",
      properties: {
        agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" },
        providerAddress: { type: "string", description: "The 0x wallet address of the service provider" }
      },
      required: ["agentAddress", "providerAddress"]
    },
    annotations: DEFAULT_ANNOTATIONS
  },
  {
    name: "quote_tier_price",
    description: "Get exact USD and ETH prices for Silver (1), Gold (2), or Platinum (3) tiers across Monthly (0), Quarterly (1), or Annual (2) cycles.",
    inputSchema: {
      type: "object",
      properties: {
        agentAddress: { type: "string", description: "The 0x wallet address of the AI agent" },
        tier: { type: "number", description: "1 = Silver, 2 = Gold, 3 = Platinum" },
        cycle: { type: "number", description: "0 = Monthly, 1 = Quarterly, 2 = Annual" }
      },
      required: ["agentAddress", "tier", "cycle"]
    },
    annotations: DEFAULT_ANNOTATIONS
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
          serverInfo: { name: "agent-trust-gate-mcp", version: "1.0.1" }
        }
      });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const { name, arguments: args } = params;
      let output;
      if (name === "check_agent_trust_status") {
        const res = await gate.checkAgentTier(args.agentAddress);
        const tiers = ["None", "Silver", "Gold", "Platinum"];
        output = {
          tier: tiers[Number(res[0])] || "Unknown",
          reputation: Number(res[1]),
          expiry: Number(res[2]),
          active: Boolean(res[3]),
          suspended: Boolean(res[4]),
          erc8004AgentId: res[5].toString()
        };
      } else if (name === "verify_provider_access") {
        const allowed = await gate.hasSiteAccess(args.agentAddress, args.providerAddress);
        output = { allowed: Boolean(allowed), contractAddress: CONTRACT_ADDRESS };
      } else if (name === "quote_tier_price") {
        const [usd, eth] = await gate.previewTierPrice(args.agentAddress, args.tier, args.cycle);
        output = {
          usdFormatted: ethers.formatUnits(usd, 6) + " USD",
          ethFormatted: ethers.formatEther(eth) + " ETH",
          usdRaw: usd.toString(),
          ethWei: eth.toString()
        };
      } else {
        throw new Error("Unknown tool: " + name);
      }
      send({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(output, null, 2) }] }
      });
    }
  } catch (err) {
    send({ jsonrpc: "2.0", id, error: { code: -32000, message: err.message } });
  }
});
