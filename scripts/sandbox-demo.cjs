const { AgentTrustGateSDK } = require("../sdk/index.js");

async function runSandboxDemo() {
  console.log("\n=== AgentTrustGate Zero-Setup Sandbox Mode (60-Second Demo) ===\n");

  const sdk = new AgentTrustGateSDK({
    sandbox: true,
    sandboxEthPriceUsd: 2500,
    providerAddress: "0x30CF47b2EEb47721D5cCD11e75cFd86E9BE3935A"
  });

  sdk.on("kill_switch", (alert) => {
    console.log("[ALERT] Velocity Kill-Switch Triggered:", JSON.stringify(alert));
  });

  const agentA = "0x1111111111111111111111111111111111111111";

  // 1. Live ETH/USD Quoting Simulation
  const weiForOneUsd = await sdk.contract.quoteUsdInEth(1_000_000);
  console.log("1. Simulated Chainlink Quote ($1.00 USD in Wei):", weiForOneUsd.toString());

  // 2. Unregistered Agent -> HTTP 402 Challenge
  const initialStatus = await sdk.verifyAgent(agentA);
  console.log("2. Unregistered Agent Access:", initialStatus.allowed, "| Tier:", initialStatus.capability.name);

  // 3. Provision Active Pass with High KYA Reputation (85)
  sdk.setSandboxAgent(agentA, { allowed: true, tier: 2, reputation: 85, erc8004AgentId: "8004" });
  const activeStatus = await sdk.verifyAgent(agentA, { bypassCache: true });
  const guardOk = sdk.evaluateSpendGuard(agentA, activeStatus.reputation, 1.0, true);
  console.log("3. Active Gold Agent (KYA 85) -> Spend Guard Allowed:", guardOk.allowed, "| Max/Min USD:", guardOk.capability.maxSpendPerMinUsd);

  const telemetry = sdk.recordTelemetry({
    agentAddress: agentA,
    erc8004AgentId: activeStatus.erc8004AgentId,
    prompt: "Fetch and summarize financial filing",
    toolChain: ["agent-safe-reader", "quoteUsdInEth"],
    fiatCostUsd: 1.0,
    ethQuoteWei: weiForOneUsd.toString(),
    kyaScore: activeStatus.reputation,
    kyaDelta: 0
  });
  console.log("4. Recorded Telemetry Event (SHA-256 Prompt Hash):", telemetry.promptHash);

  // 5. Simulate Sharp Reputation Drop (85 -> 60) -> Auto Kill-Switch
  sdk.setSandboxAgent(agentA, { allowed: true, tier: 2, reputation: 60, erc8004AgentId: "8004" });
  await sdk.verifyAgent(agentA, { bypassCache: true });
  const postDropGuard = sdk.evaluateSpendGuard(agentA, 60, 1.0);
  console.log("5. Post-Drop Spend Guard Blocked:", !postDropGuard.allowed, "| Reason:", postDropGuard.reason);

  console.log("\n=== Sandbox Demo Completed Successfully! ===\n");
}

runSandboxDemo();