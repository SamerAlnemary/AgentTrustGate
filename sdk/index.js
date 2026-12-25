const { ethers } = require("ethers");

const BUILDER_CODE = "bc_zv6ukcfq";
const BUILDER_DATA_SUFFIX = "0x62635f7a7636756b6366710b0080218021802180218021802180218021";

const ABI = [
  "function hasSiteAccess(address agent, address provider) external view returns (bool)",
  "function checkAgentTier(address agent) external view returns (uint8 effectiveTier, uint8 effectiveReputation, uint64 effectiveExpiry, bool active, bool suspended, uint256 erc8004AgentId)"
];

class AgentTrustGateSDK {
  constructor({ rpcUrl = "https://mainnet.base.org", contractAddress, providerAddress, cacheTtlMs = 15000 }) {
    this.provider = new ethers.JsonRpcProvider(rpcUrl);
    this.contract = new ethers.Contract(contractAddress, ABI, this.provider);
    this.providerAddress = providerAddress;
    this.cacheTtlMs = cacheTtlMs;
    this.cache = new Map();
  }

  async verifyAgent(agentAddress) {
    const key = `${agentAddress.toLowerCase()}_${this.providerAddress.toLowerCase()}`;
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const [allowed, tierInfo] = await Promise.all([
      this.contract.hasSiteAccess(agentAddress, this.providerAddress),
      this.contract.checkAgentTier(agentAddress)
    ]);

    const result = {
      allowed,
      tier: Number(tierInfo[0]),
      reputation: Number(tierInfo[1]),
      expiry: Number(tierInfo[2]),
      active: Boolean(tierInfo[3]),
      suspended: Boolean(tierInfo[4]),
      erc8004AgentId: tierInfo[5].toString()
    };

    this.cache.set(key, { data: result, expiresAt: Date.now() + this.cacheTtlMs });
    return result;
  }

  expressMiddleware() {
    return async (req, res, next) => {
      const agentAddress = req.headers["x-agent-address"];
      if (!agentAddress) return next(); // Standard human browser traffic passes freely

      try {
        const status = await this.verifyAgent(agentAddress);
        if (status.allowed && !status.suspended) {
          req.agentTrust = status;
          return next();
        }
        return res.status(402).json({
          error: "Payment Required: Valid AgentTrustGate pass needed",
          chainId: 8453,
          contractAddress: await this.contract.getAddress(),
          providerAddress: this.providerAddress,
        builderCode: BUILDER_CODE,
        builderDataSuffix: BUILDER_DATA_SUFFIX,
          agentStatus: status
        });
      } catch (err) {
        return res.status(500).json({ error: "AgentTrustGate verification error", details: err.message });
      }
    };
  }
}

module.exports = { AgentTrustGateSDK, BUILDER_CODE, BUILDER_DATA_SUFFIX };