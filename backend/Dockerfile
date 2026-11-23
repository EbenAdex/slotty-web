# syntax=docker/dockerfile:1.7

# ---- Build stage ---------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- Runtime stage -------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
# Non-root user; the app needs no write access to its own files.
RUN groupadd --system slotty && useradd --system --gid slotty --home /app slotty
COPY --from=build --chown=slotty:slotty /app/node_modules ./node_modules
COPY --from=build --chown=slotty:slotty /app/dist ./dist
COPY --chown=slotty:slotty package.json ./
USER slotty
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Node receives SIGTERM directly (no shell), so graceful shutdown hooks run.
CMD ["node", "dist/main.js"]
