FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/playport.db
COPY --from=dependencies /app/node_modules ./node_modules
COPY server ./server
COPY electron/database.cjs electron/gameUtils.cjs ./electron/
COPY electron/database ./electron/database
COPY electron/launchers/protocols.cjs ./electron/launchers/protocols.cjs
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "server/server.cjs"]
