# syntax=docker/dockerfile:1.7

ARG NODE_IMAGE=node:24.14.1-alpine3.21

FROM ${NODE_IMAGE} AS deps

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:${PATH}"

RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/admin-web/package.json ./apps/admin-web/
COPY apps/clinician-web/package.json ./apps/clinician-web/
COPY apps/patient-web/package.json ./apps/patient-web/
COPY packages/contracts/ ./packages/contracts/
COPY packages/ui/package.json ./packages/ui/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

FROM ${NODE_IMAGE} AS builder

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:${PATH}" \
    NEXT_TELEMETRY_DISABLED=1

RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/patient-web/node_modules ./apps/patient-web/node_modules
COPY --from=deps /app/packages/ui/node_modules ./packages/ui/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY apps/patient-web/ ./apps/patient-web/

RUN pnpm --filter @swasthyasetu/patient-web build

FROM ${NODE_IMAGE} AS runtime

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME="/pnpm" \
    PATH="/pnpm:${PATH}" \
    PORT=3100 \
    HOSTNAME=0.0.0.0

RUN corepack enable && corepack prepare pnpm@9.15.4 --activate \
    && addgroup -S -g 10001 app \
    && adduser -S -D -u 10001 -G app -h /home/app app

WORKDIR /app

COPY --chown=10001:10001 --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --chown=10001:10001 --from=builder /app/node_modules ./node_modules
COPY --chown=10001:10001 --from=builder /app/packages ./packages
COPY --chown=10001:10001 --from=builder /app/apps/patient-web ./apps/patient-web

USER 10001:10001

EXPOSE 3100

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3100/').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"]

CMD ["pnpm", "--filter", "@swasthyasetu/patient-web", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3100"]
