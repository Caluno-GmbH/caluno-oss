# syntax=docker/dockerfile:1
# Bun is the package manager and script runner; `nest build` and the server
# itself execute on Node. The runner keeps the bun binary only for the
# entrypoint's TypeScript scripts (migrations, seeds, fixtures).
FROM ghcr.io/caluno-gmbh/mirror/oven-bun:1 AS bun

FROM node:26-slim AS builder

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
# `bunx` is a symlink to `bun` in the oven-bun image; Bun picks the mode from argv[0].
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx

WORKDIR /app

ENV NODE_ENV=production

# Manifests only, so the install below is keyed on the lockfile and survives
# source-only commits. The cache mount helps local builds; CI runners are
# ephemeral, so the layer cache is what pays off there.
COPY package.json bun.lock turbo.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY packages/bundle-email/package.json ./packages/bundle-email/
COPY packages/data/package.json ./packages/data/
COPY packages/ui/package.json ./packages/ui/
COPY packages/observability/package.json ./packages/observability/
COPY packages/ics/package.json ./packages/ics/
COPY packages/lifespan/package.json ./packages/lifespan/
COPY packages/password-policy/package.json ./packages/password-policy/
COPY packages/typescript-config/package.json ./packages/typescript-config/

# --ignore-scripts: @repo/data's postinstall runs codegen, which needs source.
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts

COPY apps/backend ./apps/backend
COPY packages/bundle-email ./packages/bundle-email
COPY packages/data ./packages/data
COPY packages/ui ./packages/ui
COPY packages/observability ./packages/observability
COPY packages/ics ./packages/ics
COPY packages/lifespan ./packages/lifespan
COPY packages/password-policy ./packages/password-policy
COPY packages/typescript-config ./packages/typescript-config

# The @repo/data postinstall, deferred from the install above.
RUN bun run --cwd packages/data codegen

# Build @repo/observability (dist/ is dockerignored, so it must be built in-image)
RUN bun run --cwd packages/observability build
RUN bun run --cwd packages/ics build
RUN bun run --cwd packages/lifespan build
RUN bun run --cwd packages/password-policy build
RUN bun run --cwd packages/bundle-email build

# Build the NestJS backend (`build` is `nest build ...`; the nest bin runs on Node)
WORKDIR /app/apps/backend

ARG SENTRY_RELEASE
ARG SENTRY_ORG
ARG SENTRY_PROJECT_BACKEND
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
ENV SENTRY_ORG=${SENTRY_ORG}
ENV SENTRY_PROJECT=${SENTRY_PROJECT_BACKEND}

RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
    bun run build && \
    if [ -n "$SENTRY_RELEASE" ]; then \
      apt-get update && apt-get install -y --no-install-recommends ca-certificates && \
      bunx sentry sourcemap inject ./dist && \
      bunx sentry sourcemap upload --release "$SENTRY_RELEASE" ./dist && \
      find ./dist -name '*.map' -delete; \
    fi


FROM node:26-slim AS runner

# Only for docker-entrypoint.sh's `bun run db:*` / `terms:publish` scripts, which
# are TypeScript (and migrate.mts uses Bun's shell). The server runs on Node.
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
# `bunx` is a symlink to `bun` in the oven-bun image; Bun picks the mode from argv[0].
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx

WORKDIR /app

ENV NODE_ENV=production

# Manifests, install, then source — same ordering as the builder stage.
COPY package.json bun.lock turbo.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY packages/bundle-email/package.json ./packages/bundle-email/
COPY packages/data/package.json ./packages/data/
COPY packages/ui/package.json ./packages/ui/
COPY packages/observability/package.json ./packages/observability/
COPY packages/ics/package.json ./packages/ics/
COPY packages/lifespan/package.json ./packages/lifespan/
COPY packages/password-policy/package.json ./packages/password-policy/
COPY packages/typescript-config/package.json ./packages/typescript-config/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --ignore-scripts

COPY apps/backend ./apps/backend
COPY packages/bundle-email ./packages/bundle-email
COPY packages/data ./packages/data
COPY packages/ui ./packages/ui
COPY packages/observability ./packages/observability
COPY packages/ics ./packages/ics
COPY packages/lifespan ./packages/lifespan
COPY packages/password-policy ./packages/password-policy
COPY packages/typescript-config ./packages/typescript-config
# Compiled @repo/observability output (dist/ is dockerignored — built in the builder stage)
COPY --from=builder /app/packages/observability/dist ./packages/observability/dist
COPY --from=builder /app/packages/ics/dist ./packages/ics/dist
COPY --from=builder /app/packages/lifespan/dist ./packages/lifespan/dist
COPY --from=builder /app/packages/password-policy/dist ./packages/password-policy/dist
COPY --from=builder /app/packages/bundle-email/dist ./packages/bundle-email/dist

ARG SENTRY_RELEASE
ENV SENTRY_RELEASE=${SENTRY_RELEASE}

WORKDIR /app/apps/backend

# Copy build artifacts from builder stage
COPY --from=builder /app/apps/backend/dist ./dist

EXPOSE 8080

COPY apps/backend/docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

USER node

CMD ["./docker-entrypoint.sh"]
