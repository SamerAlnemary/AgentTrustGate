import json
import time
import urllib.request

DEFAULT_CONTRACT_ADDRESS = "0x3db1C9EAC03636C3738864e9Ee5275FB8035b148"
DEFAULT_RPC_URL = "https://mainnet.base.org"


class AgentTrustGateClient:
    """Zero-dependency Python client for verifying AI agents against AgentTrustGate on Base."""

    def __init__(
        self,
        contract_address: str = DEFAULT_CONTRACT_ADDRESS,
        provider_address: str = "0x0000000000000000000000000000000000000000",
        rpc_url: str = DEFAULT_RPC_URL,
        cache_ttl: int = 15,
    ):
        self.contract_address = contract_address.lower()
        self.provider_address = provider_address.lower()
        self.rpc_url = rpc_url
        self.cache_ttl = cache_ttl
        self._cache = {}

    def _eth_call(self, data: str) -> str:
        payload = json.dumps({
            "jsonrpc": "2.0",
            "method": "eth_call",
            "params": [{"to": self.contract_address, "data": data}, "latest"],
            "id": 1,
        }).encode("utf-8")
        req = urllib.request.Request(
            self.rpc_url,
            data=payload,
            headers={"Content-Type": "application/json", "User-Agent": "AgentTrustGate-Python/1.1.0"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            if "error" in result:
                raise RuntimeError(result["error"])
            return result["result"]

    def has_site_access(self, agent_address: str, provider_address: str = None) -> bool:
        """Check whether an AI agent currently holds active access to a provider on Base Mainnet."""
        prov = (provider_address or self.provider_address).lower()
        key = f"access_{agent_address.lower()}_{prov}"
        now = time.time()
        if key in self._cache and self._cache[key][1] > now:
            return self._cache[key][0]

        # selector for hasSiteAccess(address,address) = 0x528f7f7d
        agent_pad = agent_address.lower().replace("0x", "").rjust(64, "0")
        prov_pad = prov.replace("0x", "").rjust(64, "0")
        raw = self._eth_call("0x528f7f7d" + agent_pad + prov_pad)
        allowed = int(raw, 16) == 1
        self._cache[key] = (allowed, now + self.cache_ttl)
        return allowed

    def get_agent_trust_status(self, agent_address: str) -> dict:
        """Fetch an AI agent's tier, reputation (0-100), expiry, active/suspended status, and ERC-8004 ID."""
        key = f"tier_{agent_address.lower()}"
        now = time.time()
        if key in self._cache and self._cache[key][1] > now:
            return self._cache[key][0]

        # selector for checkAgentTier(address) = 0x7347ea62
        agent_pad = agent_address.lower().replace("0x", "").rjust(64, "0")
        raw = self._eth_call("0x7347ea62" + agent_pad).replace("0x", "")
        words = [int(raw[i : i + 64], 16) for i in range(0, 384, 64)]
        tiers = ["None", "Silver", "Gold", "Platinum"]
        status = {
            "tier": tiers[words[0]] if words[0] < len(tiers) else "Unknown",
            "reputation": words[1],
            "expiry": words[2],
            "active": bool(words[3]),
            "suspended": bool(words[4]),
            "erc8004_agent_id": words[5],
        }
        self._cache[key] = (status, now + self.cache_ttl)
        return status