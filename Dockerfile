FROM node:20-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json knexfile.ts ./
COPY src ./src

RUN pnpm run build

# Production image
FROM node:20-alpine

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/dist ./dist
COPY knexfile.ts ./
COPY src/db/migrations ./src/db/migrations

ENV NODE_ENV=production
EXPOSE 3000

# Run migrations then start the API
CMD ["sh", "-c", "node dist/db/runMigrations.js && node dist/index.js"]
