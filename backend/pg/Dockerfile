# Build from the backend/ folder (the pnpm workspace root), e.g.
#   docker build -f pg/Dockerfile -t findmypg-pg .
# On Railway: root directory "backend", Dockerfile path "pg/Dockerfile".
# Run migrations before each deploy: npx prisma migrate deploy

# Stage 1: build
FROM node:20-alpine AS build
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY pg/package.json pg/
RUN pnpm install --frozen-lockfile --filter ./pg
COPY pg/ pg/
RUN pnpm --filter ./pg run build

# Stage 2: runtime
FROM node:20-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /repo/pg
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/pg/node_modules ./node_modules
COPY --from=build /repo/pg/dist ./dist
COPY --from=build /repo/pg/prisma ./prisma
COPY --from=build /repo/pg/package.json ./package.json
USER app
EXPOSE 8084
CMD ["node", "dist/main.js"]
