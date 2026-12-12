# syntax=docker/dockerfile:1.7

FROM node:22.23.4-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json .npmrc turbo.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

# GitHub Packages auth comes in as a build secret so the token never lands in a layer.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc,required=true npm ci
RUN npm --workspace @constancia/api-client run build

ARG WORKSPACE
ENV WORKSPACE=${WORKSPACE}

WORKDIR /app/${WORKSPACE}
