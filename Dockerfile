# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat dumb-init
# pnpm version is pinned by "packageManager" in package.json
RUN corepack enable
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=true
WORKDIR /usr/src/app


FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile


FROM deps AS dev
ENV NODE_ENV=development
COPY tsconfig*.json .swcrc nest-cli.json ./
COPY src ./src
EXPOSE 3000 9229
CMD ["pnpm", "run", "start:dev"]


FROM deps AS build
COPY tsconfig*.json .swcrc nest-cli.json ./
COPY src ./src
RUN pnpm run build && pnpm prune --prod


FROM base AS prod
ENV NODE_ENV=production
ARG PORT=3000
ENV PORT=$PORT

# Files stay root-owned: the app only needs to read them
COPY --from=build /usr/src/app/package.json ./
COPY --from=build /usr/src/app/node_modules ./node_modules
COPY --from=build /usr/src/app/dist ./dist

USER node
EXPOSE $PORT

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/healthcheck').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main.js"]
