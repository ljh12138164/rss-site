FROM node:24-alpine AS builder
COPY --from=oven/bun:1-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
RUN npm install --global pnpm@11.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/signals/package.json packages/signals/package.json
COPY apps/web-nitro/package.json apps/web-nitro/package.json
COPY apps/web/package.json apps/web/package.json
COPY server/api/package.json server/api/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY packages/signals packages/signals
COPY shared shared
COPY apps/web-nitro apps/web-nitro
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV SITE_URL=https://news.ljhboard.cn \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
RUN pnpm --filter @rss-site/web-nitro build
# Keep mtranserver isolated so Bun resolves it reliably without pnpm link traversal.
RUN npm install --prefix /mtran-runtime --omit=dev --ignore-scripts --no-audit --no-fund mtranserver@4.0.33

FROM oven/bun:1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 \
    SITE_URL=https://news.ljhboard.cn \
    API_INTERNAL_URL=http://rss-site-api:3000 \
    MT_CONFIG_DIR=/app/data/mtran/config \
    MT_MODEL_DIR=/app/data/mtran/models
RUN mkdir -p /app/data/mtran/config /app/data/mtran/models && chown -R bun:bun /app
COPY --from=builder --chown=bun:bun /app/apps/web-nitro/.output ./.output
COPY --from=builder --chown=bun:bun /app/apps/web-nitro/scripts/prepare-translation.mjs ./scripts/prepare-translation.mjs
COPY --from=builder --chown=bun:bun /mtran-runtime/node_modules ./node_modules
USER bun
RUN bun -e "const { MTran } = await import('mtranserver'); if (typeof MTran !== 'function') throw new Error('Missing MTran export')"
EXPOSE 3000
HEALTHCHECK --interval=30s --start-interval=10s --timeout=3s --start-period=60s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:3000/sw.js || exit 1
CMD ["sh", "-c", "bun scripts/prepare-translation.mjs && exec bun --smol .output/server/index.mjs"]
