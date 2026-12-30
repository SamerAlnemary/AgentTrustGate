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

  it("verifies EIP-191 wallet signatures and blocks replay or spoofing", async function () {
    const { ethers } = require("ethers");
    const wallet = ethers.Wallet.createRandom();
    const attacker = ethers.Wallet.createRandom();
    const ts = Date.now().toString();
    const nonce = "nonce-001";
    const msg = AgentTrustGateSDK.buildAuthMessage({
      agentAddress: wallet.address,
      providerAddress: sdk.providerAddress || "0x0000000000000000000000000000000000000000",
      chainId: sdk.chainId || 8453,
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/v1/read"
    });
    const validSig = await wallet.signMessage(msg);
    const spoofedSig = await attacker.signMessage(msg);

    const bad = sdk.verifySignedRequest({
      agentAddress: wallet.address,
      signature: spoofedSig,
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/v1/read"
    });
    assert.strictEqual(bad.valid, false);
    assert.strictEqual(bad.reason, "SIGNATURE_MISMATCH");

    const ok = sdk.verifySignedRequest({
      agentAddress: wallet.address,
      signature: validSig,
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/v1/read"
    });
    assert.strictEqual(ok.valid, true);

    const replay = sdk.verifySignedRequest({
      agentAddress: wallet.address,
      signature: validSig.toUpperCase(),
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/v1/read"
    });
    assert.strictEqual(replay.valid, false);
    assert.strictEqual(replay.reason, "REPLAY_DETECTED");

    const missingNonce = sdk.verifySignedRequest({
      agentAddress: wallet.address,
      signature: validSig,
      timestamp: ts,
      nonce: "",
      method: "GET",
      path: "/v1/read"
    });
    assert.strictEqual(missingNonce.valid, false);
    assert.strictEqual(missingNonce.reason, "MISSING_NONCE");
  });

  it("enforces fail-closed 401 in expressMiddleware when headers or signatures are missing", async function () {
    const { ethers } = require("ethers");
    const sbSdk = new AgentTrustGateSDK({ sandbox: true });
    const wallet = ethers.Wallet.createRandom();
    sbSdk.setSandboxAgent(wallet.address, { allowed: true, tier: 2, reputation: 90 });

    const mw = sbSdk.expressMiddleware({ estimateCostUsd: () => 0.05 });

    const makeRes = () => {
      const r = { statusCode: 200, body: null };
      r.status = (code) => { r.statusCode = code; return r; };
      r.json = (data) => { r.body = data; return r; };
      return r;
    };

    // 1. Missing headers -> 401
    const res1 = makeRes();
    let nextCalled = false;
    await mw({ headers: {}, method: "GET", path: "/v1/read" }, res1, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res1.statusCode, 401);

    // 2. Valid signed headers -> next()
    const ts = Date.now().toString();
    const nonce = "req-123";
    const msg = AgentTrustGateSDK.buildAuthMessage({
      agentAddress: wallet.address,
      providerAddress: sbSdk.providerAddress || "0x0000000000000000000000000000000000000000",
      chainId: sdk.chainId || 8453,
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/v1/read"
    });
    const sig = await wallet.signMessage(msg);
    const res2 = makeRes();
    await mw(
      {
        headers: {
          "x-agent-address": wallet.address,
          "x-agent-signature": sig,
          "x-agent-timestamp": ts,
          "x-agent-nonce": nonce
        },
        method: "GET",
        path: "/v1/read"
      },
      res2,
      () => { nextCalled = true; }
    );
    assert.strictEqual(nextCalled, true);
  });

  it("supports mounted Express sub-paths (originalUrl) and strips query strings from Path", async function () {
    const sbSdk = new AgentTrustGateSDK({ sandbox: true });
    const wallet = ethers.Wallet.createRandom();
    const ts = Date.now().toString();
    const nonce = "mount-subpath-nonce-1";

    // Client signs the full pathname "/api/data" (without ?url=...)
    const msg = AgentTrustGateSDK.buildAuthMessage({
      agentAddress: wallet.address,
      providerAddress: sbSdk.providerAddress || "0x0000000000000000000000000000000000000000",
      chainId: sbSdk.chainId || 8453,
      timestamp: ts,
      nonce,
      method: "GET",
      path: "/api/data",
    });
    const sig = await wallet.signMessage(msg);

    // Express mounted at app.use("/api/data", middleware) sets req.path = "/" and req.originalUrl = "/api/data?url=https://example.com"
    const req = {
      method: "GET",
      path: "/",
      originalUrl: "/api/data?url=https://example.com",
      headers: {
        "x-agent-address": wallet.address,
        "x-agent-signature": sig,
        "x-agent-timestamp": ts,
        "x-agent-nonce": nonce,
      },
    };
    const res = {
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };

    let nextCalled = false;
    const mw = sbSdk.expressMiddleware({ requireTier: 0 });
    await mw(req, res, () => { nextCalled = true; });

    // Signature verification passed on mounted sub-path + query string (proceeded past 401 to 402 tier check)
    assert.strictEqual(res.statusCode, 402);
    assert.notStrictEqual(res.statusCode, 401);
  });
});