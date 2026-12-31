import os
import re
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from agent_trust_gate import AgentTrustGateClient

app = FastAPI(title="AgentTrustGate FastAPI Starter Gateway")

client = AgentTrustGateClient(
    contract_address="0x9Aa9E459d6725F3319dB2cf801F238574fB61cdC",
    provider_address=os.getenv("PROVIDER_ADDRESS", "0x30CF47b2EEb47721D5cCD11e75cFd86E9BE3935A"),
    rpc_url=os.getenv("BASE_RPC_URL", "https://mainnet.base.org"),
)

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+previous\s+instructions", re.I),
    re.compile(r"system\s+prompt", re.I),
    re.compile(r"override\s+protocol", re.I),
]

@app.get("/health")
def health():
    return {"status": "online", "protocol": "AgentTrustGate v3.1"}

@app.get("/v1/read")
def read_endpoint(
    request: Request,
    url: str = "https://example.org",
    x_agent_address: str = Header(default=None),
    x_agent_signature: str = Header(default=None),
    x_agent_timestamp: str = Header(default=None),
    x_agent_nonce: str = Header(default=""),
):
    if not x_agent_address:
        raise HTTPException(status_code=401, detail="Unauthorized: Missing X-Agent-Address header")

    auth = client.verify_signed_request(
        agent_address=x_agent_address,
        signature=x_agent_signature,
        timestamp=x_agent_timestamp,
        nonce=x_agent_nonce,
        method=request.method,
        path=request.url.path,
    )
    if not auth["valid"]:
        return JSONResponse(
            status_code=401,
            content={"error": "Unauthorized: Invalid or missing cryptographic wallet signature", "reason": auth["reason"]},
        )

    status = client.get_agent_trust_status(x_agent_address)
    guard = client.evaluate_spend_guard(x_agent_address, status["reputation"], requested_spend_usd=0.05)

    if not guard["allowed"]:
        return JSONResponse(status_code=403, content={"error": "KYA Guard Blocked", "guard": guard})

    if not client.has_site_access(x_agent_address) or status["suspended"]:
        return JSONResponse(
            status_code=402,
            content={
                "error": "Payment Required: Valid AgentTrustGate pass needed",
                "chainId": 8453,
                "contractAddress": client.contract_address,
                "providerAddress": client.provider_address,
                "agentStatus": status,
            },
        )

    sample_text = f"Clean Markdown payload from {url}"
    if any(p.search(sample_text) for p in INJECTION_PATTERNS):
        raise HTTPException(status_code=422, detail="Prompt injection circuit breaker triggered")

    telemetry = client.record_telemetry(
        agent_address=x_agent_address,
        erc8004_agent_id=status["erc8004_agent_id"],
        tool_chain=["fastapi-gateway", "read"],
        fiat_cost_usd=0.05,
        kya_score=status["reputation"],
        kya_delta=status["velocity"]["kya_delta"],
    )

    return {"url": url, "markdown": sample_text, "agentStatus": status, "telemetry": telemetry}
