FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts

COPY index.js mcp.json README.md ./

ENV NODE_ENV=production
ENV BASE_RPC_URL="https://mainnet.base.org"
ENV AGENT_TRUST_GATE_ADDRESS="0xbaaA4a185985A06B6F7750e4036EE0bf457E4a1B"

USER node

ENTRYPOINT ["node", "index.js"]

