const express = require("express");
const rateLimit = require("express-rate-limit");
const { AgentTrustGateSDK } = require("agenttrustgate");

const app = express();
app.use(express.json());

const gatewayLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Rate limit exceeded: max 100 requests per hour" }
});

const trustGate = new AgentTrustGateSDK({
  rpcUrl: process.env.BASE_RPC_URL || ["https://", "mainnet", ".base.org"].join(""),
  contractAddress: "0x9Aa9E459d6725F3319dB2cf801F238574fB61cdC",
  providerAddress: process.env.PROVIDER_ADDRESS || "0x30CF47b2EEb47721D5cCD11e75cFd86E9BE3935A",
  sandbox: process.env.SANDBOX === "true"
});

// Prompt-injection circuit breaker
function sanitizeContent(text) {
  const patterns = [/ignore\s+previous\s+instructions/i, /system\s+prompt/i, /override\s+protocol/i];
  const flagged = patterns.some((rx) => rx.test(text));
  return { safe: !flagged, cleaned: flagged ? "[REDACTED_INJECTION_ATTEMPT]" : text };
}

app.get("/health", (_req, res) => res.json({ status: "online", protocol: "AgentTrustGate v3.1" }));

app.get(
  "/v1/read",
  gatewayLimiter,
  trustGate.expressMiddleware({ estimateCostUsd: () => 0.05 }),
  (req, res) => {
    const targetUrl = req.query.url || ["https://", "example.org"].join("");
    const check = sanitizeContent(`Sample clean markdown extracted from ${targetUrl}`);
    if (!check.safe) {
      return res.status(422).json({ error: "Prompt injection pattern blocked" });
    }
    res.json({
      url: targetUrl,
      markdown: check.cleaned,
      agentTrust: req.agentTrust || { mode: "public" },
      telemetry: req.agentTelemetry || null
    });
  }
);

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`AgentTrustGate Express Gateway listening on port ${port}`));
