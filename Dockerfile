FROM node:22-bookworm-slim AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/server/package.json ./packages/server/
COPY packages/web/package.json ./packages/web/
COPY scripts ./scripts

RUN npm ci

COPY packages/shared ./packages/shared
COPY packages/server ./packages/server
COPY packages/web ./packages/web

RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runner

LABEL org.opencontainers.image.title="OpenPaper Hub" \
      org.opencontainers.image.description="Modular, battery-first Docker control hub for paperlesspaper OpenPaper L & OpenPaper 7 E-Ink frames" \
      org.opencontainers.image.source="https://github.com/Sneakamaila/openpaper-hub" \
      org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0"

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-dejavu-core \
    fonts-noto-core \
    ca-certificates \
    tzdata \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production \
    PORT=8765 \
    HOST=0.0.0.0 \
    TZ=Europe/Berlin \
    CONFIG_DIR=/config \
    MEDIA_DIR=/media \
    CHROME_PATH=/usr/bin/chromium

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/server/package.json ./packages/server/
COPY --from=builder /app/packages/server/dist ./packages/server/dist
COPY --from=builder /app/packages/server/public ./packages/server/public
COPY LICENSE THIRD_PARTY_NOTICES.md ./

RUN mkdir -p /config /media

EXPOSE 8765
VOLUME ["/config", "/media"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8765/api/health || exit 1

CMD ["node", "packages/server/dist/index.js"]
