# Build from the backend/ folder (the pnpm workspace root), e.g.
#   docker build -f media/Dockerfile -t findmypg-media .
# On Railway: root directory "backend", Dockerfile path "media/Dockerfile".
# Run migrations before each deploy: npx prisma migrate deploy

# Stage 1: build
FROM node:20-alpine AS build
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY media/package.json media/
RUN pnpm install --frozen-lockfile --filter ./media
COPY media/ media/
RUN pnpm --filter ./media run build

# Stage 2: runtime
FROM node:20-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /repo/media
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/media/node_modules ./node_modules
COPY --from=build /repo/media/dist ./dist
COPY --from=build /repo/media/prisma ./prisma
COPY --from=build /repo/media/package.json ./package.json
USER app
EXPOSE 8083
CMD ["node", "dist/main.js"]
