# Build from the backend/ folder (the pnpm workspace root), e.g.
#   docker build -f users/Dockerfile -t findmypg-users .
# On Railway: root directory "backend", Dockerfile path "users/Dockerfile".
# Run migrations before each deploy: npx prisma migrate deploy

# Stage 1: build
FROM node:20-alpine AS build
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY users/package.json users/
RUN pnpm install --frozen-lockfile --filter ./users
COPY users/ users/
RUN pnpm --filter ./users run build

# Stage 2: runtime
FROM node:20-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /repo/users
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/users/node_modules ./node_modules
COPY --from=build /repo/users/dist ./dist
COPY --from=build /repo/users/prisma ./prisma
COPY --from=build /repo/users/package.json ./package.json
USER app
EXPOSE 8082
CMD ["node", "dist/main.js"]
