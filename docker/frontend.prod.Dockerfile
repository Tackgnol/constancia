# syntax=docker/dockerfile:1.7

FROM node:22.23.4-bookworm-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json .npmrc turbo.json tsconfig.base.json orval.config.ts ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
# The GitHub Packages token for @tackgnol/* is mounted for this step alone, so no image layer
# holds it. The committed .npmrc carries only the registry mapping.
RUN --mount=type=secret,id=npmrc,required=true,target=/root/.npmrc npm ci

FROM deps AS build
RUN npx turbo run build --filter=@constancia/frontend...

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app /app
RUN npm prune --omit=dev \
  && chown -R node:node /app
USER node
WORKDIR /app/apps/frontend
CMD ["npm", "run", "start"]
