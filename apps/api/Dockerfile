# Build context is the repo root (see deploy/compose.yaml).
FROM node:24.22.3-slim
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --prod --filter @jachwi/api...

COPY packages/shared/src packages/shared/src
COPY apps/api/src apps/api/src

# Without user namespaces a container uid is the same uid on the host, and 1000 (the
# image's node user) is usually the server's login user, often with passwordless sudo.
# 10001 owns nothing on the host.
RUN groupadd --gid 10001 app \
 && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin app \
 && mkdir /data && chown app:app /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/data
WORKDIR /app/apps/api
USER app
CMD ["node", "src/server.ts"]
