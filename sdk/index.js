const crypto = require("crypto");
const { EventEmitter } = require("events");
const { ethers } = require("ethers");

const BUILDER_CODE = "bc_zv6ukcfq";
const BUILDER_DATA_SUFFIX = "0x62635f7a7636756b6366710b00802180218021802180218021802180218021";

const ABI = [
  "function hasSiteAccess(address agent, address provider) external view returns (bool)",
  "function checkAgentTier(address agent) external view returns (uint8 effectiveTier, uint8 effectiveReputation, uint64 effectiveExpiry, bool active, bool suspended, uint256 erc8004AgentId)",
  "function quoteUsdInEth(uint256 usdAmount6Dec) external view returns (uint256)"
];

const DEFAULT_CAPABILITY_TIERS = {
  readOnly: {
    name: "READ_ONLY",
    minScore: 0,
    maxScore: 40,
    canSpend402: false,
    maxSpendPerMinUsd: 0,
    allowBatchedCalls: false
  },
  cappedSpend: {
    name: "CAPPED_SPEND",
    minScore: 41,
    maxScore: 70,
    canSpend402: true,
    maxSpendPerMinUsd: 5.0,
    allowBatchedCalls: false
  },
  highLimit: {
    name: "HIGH_LIMIT_BATCHED",
    minScore: 71,
    maxScore: 100,
    canSpend402: true,
    maxSpendPerMinUsd: 50.0,
    allowBatchedCalls: true
  }
};

class AgentTrustGateSDK extends EventEmitter {
  constructor({
    rpcUrl = "https://mainnet.base.org",
    contractAddress,
    providerAddress,
    cacheTtlMs = 15000,
    sandbox = false,
    sandboxEthPriceUsd = 2500,
    capabilityTiers = DEFAULT_CAPABILITY_TIERS,
    killSwitch = { dropThreshold: 15, windowMs: 10 * 60 * 1000 }
  }) {
    super();
    this.sandbox = Boolean(sandbox);
    this.sandboxEthPriceUsd = Number(sandboxEthPriceUsd) || 2500;
    this.sandboxAgents = new Map();
    this.usedAuthNonces = new Map();
    this.providerAddress = providerAddress || "0x0000000000000000000000000000000000000000";
    if (!this.sandbox) {
      this.provider = new ethers.JsonRpcProvider(rpcUrl);
      this.contract = new ethers.Contract(contractAddress, ABI, this.provider);
    } else {
      this.provider = null;
      this.contract = {
        getAddress: async () => contractAddress || "0x0000000000000000000000000000000000000402",
        quoteUsdInEth: async (usd6Dec) => {
          const usd = Number(usd6Dec) / 1_000_000;
          const wei = BigInt(Math.round((usd / this.sandboxEthPriceUsd) * 1e18));
          return wei;
        }
      };
    }
    this.cacheTtlMs = cacheTtlMs;
    this.capabilityTiers = capabilityTiers;
    this.killSwitchConfig = {
      dropThreshold: killSwitch?.dropThreshold ?? 15,
      windowMs: killSwitch?.windowMs ?? 10 * 60 * 1000
    };

    this.cache = new Map();
    this.reputationHistory = new Map();
    this.revokedAgents = new Map();
    this.spendWindows = new Map();
    this.telemetryTimeline = [];
  }

  static hashPrompt(promptText) {
    if (!promptText) return null;
    return "0x" + crypto.createHash("sha256").update(String(promptText)).digest("hex");
  }

  setSandboxAgent(agentAddress, profile = {}) {
    const key = agentAddress.toLowerCase();
    const existing = this.sandboxAgents.get(key) || {
      allowed: true,
      tier: 2,
      reputation: 85,
      expiry: Math.floor(Date.now() / 1000) + 86400,
      active: true,
      suspended: false,
      erc8004AgentId: "101"
    };
    const updated = { ...existing, ...profile };
    this.sandboxAgents.set(key, updated);
    this.cache.clear();
    return updated;
  }

  setSandboxEthPrice(usdPrice) {
    this.sandboxEthPriceUsd = Number(usdPrice);
  }

  getCapabilityTier(reputationScore) {
    const score = Number(reputationScore);
    if (score <= this.capabilityTiers.readOnly.maxScore) {
      return { ...this.capabilityTiers.readOnly, score };
    }
    if (score <= this.capabilityTiers.cappedSpend.maxScore) {
      return { ...this.capabilityTiers.cappedSpend, score };
    }
    return { ...this.capabilityTiers.highLimit, score };
  }

  _trackReputationVelocity(agentAddress, currentReputation, now = Date.now()) {
    const key = agentAddress.toLowerCase();
    const history = this.reputationHistory.get(key) || [];
    const cutoff = now - this.killSwitchConfig.windowMs;

    const recent = history.filter((entry) => entry.timestamp >= cutoff);
    const previousEntry = recent.length > 0 ? recent[recent.length - 1] : null;
    const kyaDelta = previousEntry ? currentReputation - previousEntry.reputation : 0;

    recent.push({ reputation: currentReputation, timestamp: now });
    this.reputationHistory.set(key, recent);

    const peakReputation = recent.reduce((max, item) => Math.max(max, item.reputation), currentReputation);
    const totalDrop = peakReputation - currentReputation;

    if (totalDrop >= this.killSwitchConfig.dropThreshold && !this.revokedAgents.has(key)) {
      const revocationRecord = {
        agentAddress: key,
        reason: "VELOCITY_KILL_SWITCH_TRIGGERED",
        peakReputation,
        currentReputation,
        drop: totalDrop,
        windowMs: this.killSwitchConfig.windowMs,
        revokedAt: now
      };
      this.revokedAgents.set(key, revocationRecord);
      this.emit("kill_switch", revocationRecord);
    }

    return {
      kyaDelta,
      peakReputation,
      windowDrop: totalDrop,
      killSwitchRevoked: this.revokedAgents.has(key)
    };
  }

  isAgentRevoked(agentAddress) {
    return this.revokedAgents.get(agentAddress.toLowerCase()) || null;
  }

  resetKillSwitch(agentAddress) {
    return this.revokedAgents.delete(agentAddress.toLowerCase());
  }
  evaluateSpendGuard(agentAddress, reputationScore, requestedSpendUsd = 0, isBatched = false, now = Date.now()) {
    const key = agentAddress.toLowerCase();
    const revocation = this.isAgentRevoked(key);
    if (revocation) {
      return { allowed: false, reason: "KILL_SWITCH_ACTIVE", revocation };
    }

    const cap = this.getCapabilityTier(reputationScore);
    if (!cap.canSpend402 && requestedSpendUsd > 0) {
      return { allowed: false, reason: "KYA_READ_ONLY_TIER", capability: cap };
    }

    if (isBatched && !cap.allowBatchedCalls) {
      return { allowed: false, reason: "KYA_BATCHING_NOT_ALLOWED", capability: cap };
    }

    const windowStart = now - 60 * 1000;
    const entries = (this.spendWindows.get(key) || []).filter((e) => e.timestamp >= windowStart);
    const spentLastMinute = entries.reduce((sum, e) => sum + e.amountUsd, 0);

    if (spentLastMinute + requestedSpendUsd > cap.maxSpendPerMinUsd) {
      return {
        allowed: false,
        reason: "KYA_PER_MINUTE_SPEND_CAP_EXCEEDED",
        capability: cap,
        spentLastMinute,
        requestedSpendUsd
      };
    }

    if (requestedSpendUsd > 0) {
      entries.push({ amountUsd: requestedSpendUsd, timestamp: now });
      this.spendWindows.set(key, entries);
    }

    return {
      allowed: true,
      capability: cap,
      remainingBudgetPerMinUsd: cap.maxSpendPerMinUsd - (spentLastMinute + requestedSpendUsd)
    };
  }

  recordTelemetry({
    agentAddress,
    erc8004AgentId = "0",
    prompt = null,
    promptHash = null,
    toolChain = [],
    fiatCostUsd = 0,
    ethQuoteWei = null,
    kyaScore = null,
    kyaDelta = 0,
    action = "HTTP_402_EXECUTION",
    metadata = {}
  }) {
    const event = {
      timestamp: new Date().toISOString(),
      agentId: agentAddress.toLowerCase(),
      erc8004AgentId: String(erc8004AgentId),
      promptHash: promptHash || AgentTrustGateSDK.hashPrompt(prompt),
      toolChain: Array.isArray(toolChain) ? toolChain : [toolChain],
      fiatCostUsd: Number(fiatCostUsd),
      ethQuoteWei: ethQuoteWei ? String(ethQuoteWei) : null,
      kyaScore: kyaScore !== null ? Number(kyaScore) : null,
      kyaDelta: Number(kyaDelta),
      action,
      metadata
    };

    this.telemetryTimeline.push(event);
    if (this.telemetryTimeline.length > 1000) {
      this.telemetryTimeline.shift();
    }
    this.emit("telemetry", event);
    return event;
  }

  getTelemetryTimeline(agentAddress = null) {
    if (!agentAddress) return [...this.telemetryTimeline];
    const target = agentAddress.toLowerCase();
    return this.telemetryTimeline.filter((item) => item.agentId === target);
  }

  async verifyAgent(agentAddress, { bypassCache = false } = {}) {
    const key = `${agentAddress.toLowerCase()}_${this.providerAddress.toLowerCase()}`;
    const cached = this.cache.get(key);
    if (!bypassCache && cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    let allowed, tierInfo;
    if (this.sandbox) {
      const mock = this.sandboxAgents.get(agentAddress.toLowerCase()) || {
        allowed: false,
        tier: 0,
        reputation: 50,
        expiry: 0,
        active: false,
        suspended: false,
        erc8004AgentId: "0"
      };
      allowed = mock.allowed;
      tierInfo = [mock.tier, mock.reputation, mock.expiry, mock.active, mock.suspended, mock.erc8004AgentId];
    } else {
      [allowed, tierInfo] = await Promise.all([
        this.contract.hasSiteAccess(agentAddress, this.providerAddress),
        this.contract.checkAgentTier(agentAddress)
      ]);
    }

    const reputation = Number(tierInfo[1]);
    const velocity = this._trackReputationVelocity(agentAddress, reputation);
    const capability = this.getCapabilityTier(reputation);

    const result = {
      allowed: Boolean(allowed) && !velocity.killSwitchRevoked,
      tier: Number(tierInfo[0]),
      reputation,
      expiry: Number(tierInfo[2]),
      active: Boolean(tierInfo[3]),
      suspended: Boolean(tierInfo[4]),
      erc8004AgentId: tierInfo[5].toString(),
      capability,
      velocity
    };

    this.cache.set(key, { data: result, expiresAt: Date.now() + this.cacheTtlMs });
    return result;
  }

  static buildAuthMessage({
    agentAddress,
    providerAddress = "0x0000000000000000000000000000000000000000",
    chainId = 8453,
    timestamp,
    nonce,
    method = "GET",
    path = "/",
  }) {
    return [
      "AgentTrustGate Auth",
      `ChainId: ${Number(chainId)}`,
      `Provider: ${String(providerAddress).toLowerCase()}`,
      `Agent: ${String(agentAddress).toLowerCase()}`,
      `Timestamp: ${String(timestamp)}`,
      `Nonce: ${String(nonce).trim()}`,
      `Method: ${String(method).toUpperCase()}`,
      `Path: ${String(path)}`,
    ].join("\n");
  }

  verifySignedRequest({
    agentAddress,
    providerAddress = this.providerAddress,
    chainId = this.chainId || 8453,
    signature,
    timestamp,
    nonce,
    method = "GET",
    path = "/",
    maxAgeMs = 5 * 60 * 1000,
  }) {
    if (!agentAddress || !ethers.isAddress(agentAddress)) {
      return { valid: false, reason: "INVALID_OR_MISSING_AGENT_ADDRESS" };
    }
    if (!signature || !timestamp) {
      return { valid: false, reason: "MISSING_SIGNATURE_OR_TIMESTAMP" };
    }
    const cleanNonce = nonce !== null && nonce !== undefined ? String(nonce).trim() : "";
    if (!cleanNonce) {
      return { valid: false, reason: "MISSING_NONCE" };
    }

    const tsMs = Number(timestamp) > 1e12 ? Number(timestamp) : Number(timestamp) * 1000;
    const now = Date.now();
    if (!Number.isFinite(tsMs) || Math.abs(now - tsMs) > maxAgeMs) {
      return { valid: false, reason: "EXPIRED_OR_INVALID_TIMESTAMP" };
    }

    // Case-insensitive replay protection keyed strictly on (agentAddress, nonce)
    const replayKey = `${agentAddress.toLowerCase()}:${cleanNonce}`;
    if (this.usedAuthNonces.has(replayKey)) {
      return { valid: false, reason: "REPLAY_DETECTED" };
    }

    const message = AgentTrustGateSDK.buildAuthMessage({
      agentAddress,
      providerAddress,
      chainId,
      timestamp,
      nonce: cleanNonce,
      method,
      path,
    });

    let recovered;
    try {
      recovered = ethers.verifyMessage(message, signature);
    } catch (_) {
      return { valid: false, reason: "MALFORMED_SIGNATURE" };
    }

    if (recovered.toLowerCase() !== agentAddress.toLowerCase()) {
      return { valid: false, reason: "SIGNATURE_MISMATCH" };
    }

    this.usedAuthNonces.set(replayKey, now + maxAgeMs);
    if (this.usedAuthNonces.size > 5000) {
      for (const [k, exp] of this.usedAuthNonces.entries()) {
        if (exp <= now) this.usedAuthNonces.delete(k);
      }
    }

    return { valid: true, recoveredAddress: recovered };
  }

  expressMiddleware({
    estimateCostUsd = () => 0,
    extractToolChain = (req) => [req.path],
    isBatchedRequest = (req) => Boolean(req.headers["x-agent-batch"]),
    allowAnonymous = false,
    requireSignature = true,
    maxSignatureAgeMs = 5 * 60 * 1000
  } = {}) {
    return async (req, res, next) => {
      const agentAddress = req.headers["x-agent-address"];
      if (!agentAddress) {
        if (allowAnonymous) return next();
        return res.status(401).json({
          error: "Unauthorized: Missing x-agent-address header",
          requiredHeaders: ["x-agent-address", "x-agent-signature", "x-agent-timestamp", "x-agent-nonce"]
        });
      }

      if (requireSignature) {
        const auth = this.verifySignedRequest({
          agentAddress,
          signature: req.headers["x-agent-signature"],
          timestamp: req.headers["x-agent-timestamp"],
          nonce: req.headers["x-agent-nonce"] || "",
          method: req.method,
          path: req.path || (req.originalUrl ? req.originalUrl.split("?")[0] : "/"),
          maxAgeMs: maxSignatureAgeMs
        });
        if (!auth.valid) {
          return res.status(401).json({
            error: "Unauthorized: Invalid or missing cryptographic wallet signature",
            reason: auth.reason
          });
        }
      }

      try {
        const status = await this.verifyAgent(agentAddress);
        const requestedSpendUsd = Number(await estimateCostUsd(req)) || 0;
        const batched = Boolean(isBatchedRequest(req));
        const guard = this.evaluateSpendGuard(agentAddress, status.reputation, requestedSpendUsd, batched);

        const promptInput = req.headers["x-prompt-hash"]
          ? null
          : req.body?.prompt || req.query?.prompt || null;

        let ethQuoteWei = null;
        if (requestedSpendUsd > 0) {
          try {
            const usd6Dec = Math.round(requestedSpendUsd * 1_000_000);
            ethQuoteWei = (await this.contract.quoteUsdInEth(usd6Dec)).toString();
          } catch (_) {
            ethQuoteWei = null;
          }
        }

        const telemetryEvent = this.recordTelemetry({
          agentAddress,
          erc8004AgentId: status.erc8004AgentId,
          prompt: promptInput,
          promptHash: req.headers["x-prompt-hash"] || null,
          toolChain: extractToolChain(req),
          fiatCostUsd: requestedSpendUsd,
          ethQuoteWei,
          kyaScore: status.reputation,
          kyaDelta: status.velocity.kyaDelta,
          action: guard.allowed && status.allowed && !status.suspended ? "ALLOWED" : "BLOCKED",
          metadata: { guardReason: guard.reason || null }
        });

        if (!guard.allowed) {
          return res.status(403).json({
            error: "AgentTrustGate KYA Capability / Kill-Switch Guard Triggered",
            reason: guard.reason,
            guard,
            telemetry: telemetryEvent
          });
        }

        if (status.allowed && !status.suspended) {
          req.agentTrust = status;
          req.agentTelemetry = telemetryEvent;
          return next();
        }

        return res.status(402).json({
          error: "Payment Required: Valid AgentTrustGate pass needed",
          chainId: 8453,
          contractAddress: await this.contract.getAddress(),
          providerAddress: this.providerAddress,
          builderCode: BUILDER_CODE,
          builderDataSuffix: BUILDER_DATA_SUFFIX,
          agentStatus: status,
          telemetry: telemetryEvent
        });
      } catch (err) {
        return res.status(500).json({ error: "AgentTrustGate verification error", details: err.message });
      }
    };
  }
}

module.exports = {
  AgentTrustGateSDK,
  BUILDER_CODE,
  BUILDER_DATA_SUFFIX,
  DEFAULT_CAPABILITY_TIERS
};