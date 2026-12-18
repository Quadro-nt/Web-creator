# Quadro Sites: Next.js 16 standalone server for the Elástika VPS (see DEPLOY_VPS.md)

# Stage 1: install dependencies from the lockfile
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Stage 2: build. NEXT_PUBLIC_* values are inlined into the bundle at this point,
# so changing any of them takes a new image.
FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT_STANDALONE=true
ARG NEXT_PUBLIC_BASE_URL
ARG NEXT_PUBLIC_WHATSAPP_NUMBER
ARG NEXT_PUBLIC_AI_ENABLED=false
ARG NEXT_PUBLIC_MEDIA_HOST
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx next build

# Stage 3: runtime, only the standalone server and its assets
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Uploaded images live in a volume mounted here; a new named volume takes this owner.
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
