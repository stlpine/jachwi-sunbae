# Runs the whole app locally the way it is deployed (built frontend + backend). Build context: repo root.
FROM node:24.22.3-slim
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
ENV HOST=0.0.0.0
WORKDIR /app

COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @jachwi/web build

EXPOSE 3000 4173
CMD ["sh", "-c", "pnpm --filter @jachwi/api start & pnpm --filter @jachwi/web preview --host 0.0.0.0 --port 4173"]
