# ============================================================================
# INTELLIWAVESTOCKAPP - API DOCKERFILE
# Multi-stage build for production
# ============================================================================

# ============================================================================
# STAGE 1: DEPENDENCIES
# ============================================================================
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma/

RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile --prod

# ============================================================================
# STAGE 2: BUILD
# ============================================================================
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY prisma ./prisma/

RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile

COPY src ./src/
RUN pnpm prisma:generate
RUN pnpm build

# ============================================================================
# STAGE 3: PRODUCTION
# ============================================================================
FROM node:20-alpine AS production
RUN apk add --no-cache tini curl

WORKDIR /app
ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY package.json ./

RUN corepack enable && corepack prepare pnpm@latest --activate

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001 -G nodejs && \
    chown -R nestjs:nodejs /app

USER nestjs

EXPOSE 4000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:4000/health || exit 1

# ============================================================================
# STAGE 4: DEVELOPMENT
# ============================================================================
FROM node:20-alpine AS development
RUN apk add --no-cache libc6-compat python3 make g++ curl
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install

COPY . .

RUN pnpm prisma:generate

EXPOSE 4000
EXPOSE 9229

CMD ["pnpm", "start:dev"]