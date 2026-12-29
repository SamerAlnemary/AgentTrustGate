const assert = require("assert");
const { AgentTrustGateSDK } = require("../sdk/index.js");

describe("AgentTrustGate SDK - KYA Capability Tiers, Telemetry & Kill-Switch", function () {
  const sdk = new AgentTrustGateSDK({
    contractAddress: "0x0000000000000000000000000000000000000001",
    providerAddress: "0x0000000000000000000000000000000000000002",
  });
  const agent = "0x00000000000000000000000000000000000000AA";

  it("enforces capability tiers by KYA reputation score", function () {
    assert.strictEqual(sdk.evaluateSpendGuard(agent, 35, 1.0).reason, "KYA_READ_ONLY_TIER");
    assert.strictEqual(sdk.evaluateSpendGuard(agent, 60, 4.0).allowed, true);
    assert.strictEqual(sdk.evaluateSpendGuard(agent, 60, 2.0).reason, "KYA_PER_MINUTE_SPEND_CAP_EXCEEDED");
    assert.strictEqual(sdk.evaluateSpendGuard(agent, 85, 10.0, true).allowed, true);
  });

  it("records structured telemetry with SHA-256 prompt hashes", function () {
    const ev = sdk.recordTelemetry({
      agentAddress: agent,
      erc8004AgentId: "42",
      prompt: "analyze market",
      toolChain: ["search", "quote"],
      fiatCostUsd: 0.25,
      kyaScore: 85,
      kyaDelta: 0,
    });
    assert.strictEqual(ev.promptHash.length, 66);
    assert.strictEqual(sdk.getTelemetryTimeline(agent).length, 1);
  });

  it("triggers velocity kill-switch on sharp reputation drop", function () {
    let triggered = false;
    sdk.on("kill_switch", () => { triggered = true; });
    sdk._trackReputationVelocity(agent, 85, 1000);
    sdk._trackReputationVelocity(agent, 65, 2000);
    assert.strictEqual(triggered, true);
    assert.strictEqual(sdk.evaluateSpendGuard(agent, 65, 1.0).reason, "KILL_SWITCH_ACTIVE");
  });
});