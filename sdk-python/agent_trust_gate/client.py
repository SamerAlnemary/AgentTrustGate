import json
import time
import urllib.request

class AgentTrustGateClient:
    """Zero-dependency Python client for verifying AI agents against AgentTrustGate on Base."""

    def __init__(self, contract_address: str, provider_address: str, rpc_url: str = "https://base.org", cache_ttl: int = 15):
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
            "id": 1
        }).encode("utf-8")
        req = urllib.request.Request(self.rpc_url, data=payload, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            if "error" in result:
                raise RuntimeError(result["error"])
            return result["result"]

    def has_site_access(self, agent_address: str) -> bool:
        key = f"{agent_address.lower()}_{self.provider_address}"
        now = time.time()
        if key in self._cache and self._cache[key][1] > now:
            return self._cache[key][0]

        # selector for hasSiteAccess(address,address) = 0x528f7f7d
        agent_pad = agent_address.lower().replace("0x", "").rjust(64, "0")
        prov_pad = self.provider_address.replace("0x", "").rjust(64, "0")
        raw = self._eth_call("0x528f7f7d" + agent_pad + prov_pad)
        allowed = int(raw, 16) == 1
        self._cache[key] = (allowed, now + self.cache_ttl)
        return allowed