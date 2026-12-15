# Build from the backend/ folder (the pnpm workspace root), e.g.
#   docker build -f auth/Dockerfile -t findmypg-auth .
# On Railway: root directory "backend", Dockerfile path "auth/Dockerfile".
# Run migrations before each deploy: npx prisma migrate deploy

# Stage 1: build
FROM node:20-alpine AS build
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY auth/package.json auth/
RUN pnpm install --frozen-lockfile --filter ./auth
COPY auth/ auth/
RUN pnpm --filter ./auth run build

# Stage 2: runtime
FROM node:20-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /repo/auth
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/auth/node_modules ./node_modules
COPY --from=build /repo/auth/dist ./dist
COPY --from=build /repo/auth/prisma ./prisma
COPY --from=build /repo/auth/package.json ./package.json
USER app
EXPOSE 8080
CMD ["node", "dist/main.js"]
