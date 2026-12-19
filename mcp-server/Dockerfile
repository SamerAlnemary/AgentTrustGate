FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts

COPY index.js mcp.json README.md ./

ENV NODE_ENV=production
ENV BASE_RPC_URL="https://mainnet.base.org"
ENV AGENT_TRUST_GATE_ADDRESS="0x3db1C9EAC03636C3738864e9Ee5275FB8035b148"

USER node

ENTRYPOINT ["node", "index.js"]

