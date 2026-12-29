# https://www.sentinelstand.com/article/docker-with-node-in-development-and-production

# Base
FROM node:24.24.0-bookworm AS base
WORKDIR /app
RUN groupmod -g 3000 node \
  && usermod -u 3000 node

# Builder
FROM base AS builder
COPY [ "package.json", "package-lock.json", ".babelrc", "./" ]
RUN npm install
COPY . .
ARG VITE_LETICIA_HOST
ARG VITE_LETICIA_PORT
ARG VITE_LETICIA_PROTOCOL
ARG VITE_LETICIA_PILOT_MODE
ARG VITE_ENABLE_GOOGLE_LOGIN
ARG VITE_ENABLE_FACEBOOK_LOGIN
ARG VITE_ENABLE_EMAIL_LOGIN
ARG VITE_LETICIA_LOCALE
ARG VITE_CURRENT_SESSION_FLOW
ARG VITE_NODE_ENV
RUN npm run build

# Release
FROM node:24.24.0-bookworm-slim AS release
WORKDIR /app
RUN groupmod -g 3000 node \
  && usermod -u 3000 node
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
EXPOSE 3001

USER node

VOLUME [ "/app/build/assets" ]

ENV NODE_ENV=production
CMD [ "node", "build/index.js" ]
