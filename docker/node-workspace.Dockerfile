# syntax=docker/dockerfile:1.7

FROM node:22.23.4-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json .npmrc turbo.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

# The GitHub Packages token for @tackgnol/* is mounted for this step alone, so no image layer
# holds it. Point NPMRC_FILE at a file holding that token (defaults to your own ~/.npmrc).
RUN --mount=type=secret,id=npmrc,required=true,target=/root/.npmrc npm ci
RUN npm --workspace @constancia/api-client run build

ARG WORKSPACE
ENV WORKSPACE=${WORKSPACE}

WORKDIR /app/${WORKSPACE}
