FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts

COPY index.js mcp.json README.md ./

ENV NODE_ENV=production
ENV BASE_RPC_URL="https://mainnet.base.org"
ENV AGENT_TRUST_GATE_ADDRESS="0x9Aa9E459d6725F3319dB2cf801F238574fB61cdC"

USER node

ENTRYPOINT ["node", "index.js"]

