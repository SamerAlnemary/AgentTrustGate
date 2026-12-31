from typing import Optional
import hashlib
import json
import time
import urllib.request
from datetime import datetime, timezone

DEFAULT_CONTRACT_ADDRESS = "0x9Aa9E459d6725F3319dB2cf801F238574fB61cdC"
DEFAULT_RPC_URL = "https://mainnet.base.org"

DEFAULT_CAPABILITY_TIERS = {
    "read_only": {
        "name": "READ_ONLY",
        "min_score": 0,
        "max_score": 40,
        "can_spend_402": False,
        "max_spend_per_min_usd": 0.0,
        "allow_batched_calls": False,
    },
    "capped_spend": {
        "name": "CAPPED_SPEND",
        "min_score": 41,
        "max_score": 70,
        "can_spend_402": True,
        "max_spend_per_min_usd": 5.0,
        "allow_batched_calls": False,
    },
    "high_limit": {
        "name": "HIGH_LIMIT_BATCHED",
        "min_score": 71,
        "max_score": 100,
        "can_spend_402": True,
        "max_spend_per_min_usd": 50.0,
        "allow_batched_calls": True,
    },
}


class AgentTrustGateClient:
    """Zero-dependency Python client for verifying AI agents against AgentTrustGate on Base."""

    def __init__(
        self,
        contract_address: str = DEFAULT_CONTRACT_ADDRESS,
        provider_address: str = "0x0000000000000000000000000000000000000000",
        rpc_url: str = DEFAULT_RPC_URL,
        cache_ttl: int = 15,
        capability_tiers: dict = None,
        kill_switch_drop_threshold: int = 15,
        kill_switch_window_sec: int = 600,
    ):
        self.contract_address = contract_address.lower()
        self.provider_address = provider_address.lower()
        self.rpc_url = rpc_url
        self.cache_ttl = cache_ttl
        self.capability_tiers = capability_tiers or DEFAULT_CAPABILITY_TIERS
        self.kill_switch_drop_threshold = kill_switch_drop_threshold
        self.kill_switch_window_sec = kill_switch_window_sec

        self._cache = {}
        self._used_auth_nonces = {}
        self._reputation_history = {}
        self._revoked_agents = {}
        self._spend_windows = {}
        self._telemetry_timeline = []
        self._telemetry_listeners = []
        self._kill_switch_listeners = []

    @staticmethod
    def hash_prompt(prompt_text: str) -> str:
        if not prompt_text:
            return None
        digest = hashlib.sha256(str(prompt_text).encode("utf-8")).hexdigest()
        return f"0x{digest}"

    def on_telemetry(self, callback):
        self._telemetry_listeners.append(callback)

    def on_kill_switch(self, callback):
        self._kill_switch_listeners.append(callback)

    def get_capability_tier(self, reputation_score: int) -> dict:
        score = int(reputation_score)
        if score <= self.capability_tiers["read_only"]["max_score"]:
            return {**self.capability_tiers["read_only"], "score": score}
        if score <= self.capability_tiers["capped_spend"]["max_score"]:
            return {**self.capability_tiers["capped_spend"], "score": score}
        return {**self.capability_tiers["high_limit"], "score": score}

    def _track_reputation_velocity(self, agent_address: str, current_reputation: int, now: float = None) -> dict:
        now = now if now is not None else time.time()
        key = agent_address.lower()
        cutoff = now - self.kill_switch_window_sec
        history = [item for item in self._reputation_history.get(key, []) if item["timestamp"] >= cutoff]

        kya_delta = current_reputation - history[-1]["reputation"] if history else 0
        history.append({"reputation": current_reputation, "timestamp": now})
        self._reputation_history[key] = history

        peak_reputation = max([item["reputation"] for item in history] + [current_reputation])
        total_drop = peak_reputation - current_reputation

        if total_drop >= self.kill_switch_drop_threshold and key not in self._revoked_agents:
            record = {
                "agent_address": key,
                "reason": "VELOCITY_KILL_SWITCH_TRIGGERED",
                "peak_reputation": peak_reputation,
                "current_reputation": current_reputation,
                "drop": total_drop,
                "window_sec": self.kill_switch_window_sec,
                "revoked_at": now,
            }
            self._revoked_agents[key] = record
            for listener in self._kill_switch_listeners:
                listener(record)

        return {
            "kya_delta": kya_delta,
            "peak_reputation": peak_reputation,
            "window_drop": total_drop,
            "kill_switch_revoked": key in self._revoked_agents,
        }

    def is_agent_revoked(self, agent_address: str):
        return self._revoked_agents.get(agent_address.lower())

    def reset_kill_switch(self, agent_address: str) -> bool:
        return self._revoked_agents.pop(agent_address.lower(), None) is not None
    def evaluate_spend_guard(
        self,
        agent_address: str,
        reputation_score: int,
        requested_spend_usd: float = 0.0,
        is_batched: bool = False,
        now: float = None,
    ) -> dict:
        now = now if now is not None else time.time()
        key = agent_address.lower()
        revocation = self.is_agent_revoked(key)
        if revocation:
            return {"allowed": False, "reason": "KILL_SWITCH_ACTIVE", "revocation": revocation}

        cap = self.get_capability_tier(reputation_score)
        if not cap["can_spend_402"] and requested_spend_usd > 0:
            return {"allowed": False, "reason": "KYA_READ_ONLY_TIER", "capability": cap}

        if is_batched and not cap["allow_batched_calls"]:
            return {"allowed": False, "reason": "KYA_BATCHING_NOT_ALLOWED", "capability": cap}

        window_start = now - 60.0
        entries = [e for e in self._spend_windows.get(key, []) if e["timestamp"] >= window_start]
        spent_last_min = sum(e["amount_usd"] for e in entries)

        if spent_last_min + requested_spend_usd > cap["max_spend_per_min_usd"]:
            return {
                "allowed": False,
                "reason": "KYA_PER_MINUTE_SPEND_CAP_EXCEEDED",
                "capability": cap,
                "spent_last_min": spent_last_min,
                "requested_spend_usd": requested_spend_usd,
            }

        if requested_spend_usd > 0:
            entries.append({"amount_usd": requested_spend_usd, "timestamp": now})
            self._spend_windows[key] = entries

        return {
            "allowed": True,
            "capability": cap,
            "remaining_budget_per_min_usd": cap["max_spend_per_min_usd"] - (spent_last_min + requested_spend_usd),
        }

    def record_telemetry(
        self,
        agent_address: str,
        erc8004_agent_id: int = 0,
        prompt: str = None,
        prompt_hash: str = None,
        tool_chain: list = None,
        fiat_cost_usd: float = 0.0,
        eth_quote_wei: int = None,
        kya_score: int = None,
        kya_delta: int = 0,
        action: str = "HTTP_402_EXECUTION",
        metadata: dict = None,
    ) -> dict:
        event = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "agent_id": agent_address.lower(),
            "erc8004_agent_id": str(erc8004_agent_id),
            "prompt_hash": prompt_hash or self.hash_prompt(prompt),
            "tool_chain": list(tool_chain) if tool_chain is not None else [],
            "fiat_cost_usd": float(fiat_cost_usd),
            "eth_quote_wei": str(eth_quote_wei) if eth_quote_wei is not None else None,
            "kya_score": int(kya_score) if kya_score is not None else None,
            "kya_delta": int(kya_delta),
            "action": action,
            "metadata": metadata or {},
        }
        self._telemetry_timeline.append(event)
        if len(self._telemetry_timeline) > 1000:
            self._telemetry_timeline.pop(0)
        for listener in self._telemetry_listeners:
            listener(event)
        return event

    def get_telemetry_timeline(self, agent_address: str = None) -> list:
        if not agent_address:
            return list(self._telemetry_timeline)
        target = agent_address.lower()
        return [item for item in self._telemetry_timeline if item["agent_id"] == target]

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
            headers={"Content-Type": "application/json", "User-Agent": "AgentTrustGate-Python/1.2.0"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            if "error" in result:
                raise RuntimeError(result["error"])
            return result["result"]

    def quote_usd_in_eth(self, usd_amount_6dec: int) -> int:
        # selector for quoteUsdInEth(uint256) = 0x5c36b186 (fallback dynamic lookup via ABI)
        val_hex = hex(int(usd_amount_6dec))[2:].rjust(64, "0")
        raw = self._eth_call("0x085cf4c9" + val_hex)
        return int(raw, 16)

    def has_site_access(self, agent_address: str, provider_address: str = None) -> bool:
        prov = (provider_address or self.provider_address).lower()
        key = f"access_{agent_address.lower()}_{prov}"
        now = time.time()
        if key in self._cache and self._cache[key][1] > now:
            return self._cache[key][0]

        agent_pad = agent_address.lower().replace("0x", "").rjust(64, "0")
        prov_pad = prov.replace("0x", "").rjust(64, "0")
        raw = self._eth_call("0x528f7f7d" + agent_pad + prov_pad)
        allowed = int(raw, 16) == 1
        self._cache[key] = (allowed, now + self.cache_ttl)
        return allowed

    def get_agent_trust_status(self, agent_address: str, bypass_cache: bool = False) -> dict:
        key = f"tier_{agent_address.lower()}"
        now = time.time()
        if not bypass_cache and key in self._cache and self._cache[key][1] > now:
            return self._cache[key][0]

        agent_pad = agent_address.lower().replace("0x", "").rjust(64, "0")
        raw = self._eth_call("0x7347ea62" + agent_pad).replace("0x", "")
        words = [int(raw[i : i + 64], 16) for i in range(0, 384, 64)]
        tiers = ["None", "Silver", "Gold", "Platinum"]
        reputation = words[1]
        velocity = self._track_reputation_velocity(agent_address, reputation, now)
        capability = self.get_capability_tier(reputation)

        status = {
            "tier": tiers[words[0]] if words[0] < len(tiers) else "Unknown",
            "reputation": reputation,
            "expiry": words[2],
            "active": bool(words[3]) and not velocity["kill_switch_revoked"],
            "suspended": bool(words[4]),
            "erc8004_agent_id": words[5],
            "capability": capability,
            "velocity": velocity,
        }
        self._cache[key] = (status, now + self.cache_ttl)
        return status

    @staticmethod
    def build_auth_message(
        agent_address: str,
        timestamp: str,
        nonce: str,
        method: str = "GET",
        path: str = "/",
        provider_address: str = "0x0000000000000000000000000000000000000000",
        chain_id: int = 8453,
    ) -> str:
        return "\n".join([
            "AgentTrustGate Auth",
            f"ChainId: {int(chain_id)}",
            f"Provider: {provider_address.lower()}",
            f"Agent: {agent_address.lower()}",
            f"Timestamp: {timestamp}",
            f"Nonce: {str(nonce).strip()}",
            f"Method: {method.upper()}",
            f"Path: {path}",
        ])

    def verify_signed_request(
        self,
        agent_address: str,
        signature: str,
        timestamp: str,
        nonce: str,
        method: str = "GET",
        path: str = "/",
        provider_address: Optional[str] = None,
        chain_id: int = 8453,
        max_age_sec: int = 300,
    ) -> dict:
        if not agent_address or not agent_address.startswith("0x") or len(agent_address) != 42:
            return {"valid": False, "reason": "INVALID_OR_MISSING_AGENT_ADDRESS"}
        if not signature or not timestamp:
            return {"valid": False, "reason": "MISSING_SIGNATURE_OR_TIMESTAMP"}
        clean_nonce = str(nonce).strip() if nonce is not None else ""
        if not clean_nonce:
            return {"valid": False, "reason": "MISSING_NONCE"}

        try:
            ts_val = float(timestamp)
            ts_sec = ts_val / 1000.0 if ts_val > 1e12 else ts_val
        except ValueError:
            return {"valid": False, "reason": "INVALID_TIMESTAMP"}

        now = time.time()
        if abs(now - ts_sec) > max_age_sec:
            return {"valid": False, "reason": "EXPIRED_TIMESTAMP"}

        # Case-insensitive replay protection keyed strictly on (agent_address, nonce)
        replay_key = f"{agent_address.lower()}:{clean_nonce}"
        if replay_key in self._used_auth_nonces:
            return {"valid": False, "reason": "REPLAY_DETECTED"}

        try:
            from eth_account import Account
            from eth_account.messages import encode_defunct
        except ImportError:
            return {"valid": False, "reason": "ETH_ACCOUNT_NOT_INSTALLED"}

        bound_provider = provider_address if provider_address is not None else self.provider_address
        message = self.build_auth_message(
            agent_address=agent_address,
            timestamp=str(timestamp),
            nonce=clean_nonce,
            method=method,
            path=path,
            provider_address=bound_provider,
            chain_id=chain_id,
        )
        try:
            recovered = Account.recover_message(encode_defunct(text=message), signature=signature)
        except Exception:
            return {"valid": False, "reason": "MALFORMED_SIGNATURE"}

        if recovered.lower() != agent_address.lower():
            return {"valid": False, "reason": "SIGNATURE_MISMATCH"}

        self._used_auth_nonces[replay_key] = now + max_age_sec
        if len(self._used_auth_nonces) > 5000:
            self._used_auth_nonces = {k: exp for k, exp in self._used_auth_nonces.items() if exp > now}

        return {"valid": True, "recovered_address": recovered}
