# The PWA built the way Netlify builds it, served by `vite preview`. Local use only
# (compose.local.yaml); production is Netlify. Build context: repo root.
FROM node:24.22.3-slim
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @jachwi/web...

COPY packages/shared packages/shared
COPY apps/web apps/web
# Baked in at build time; the browser on the host calls the api's published port.
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter @jachwi/web build

WORKDIR /app/apps/web
EXPOSE 4173
CMD ["pnpm", "preview", "--host", "0.0.0.0", "--port", "4173"]
