# Image bomberman:local: backend and game page in one image (spec 05, sections 2 and 5).
# Build by build.sh or start.sh from the repository root.

# Build stage: dev dependencies of backend and game, then the build of both.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/backend/package.json packages/backend/
COPY packages/game/package.json packages/game/
RUN npm ci --workspace @bomberman/backend --workspace @bomberman/game
COPY packages/backend packages/backend
COPY packages/game packages/game
RUN npm run build --workspace @bomberman/backend \
 && npm run build --workspace @bomberman/game

# Runtime stage: production dependencies of backend, the build output, no sources and no dev tools.
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV PORT=8080 HOST=0.0.0.0 GAME_DIST_DIR=/app/game
COPY packages/backend/package.json backend/package.json
# Not from the lock file: the runtime stage has no workspace layout. Only "ws" is a production dependency.
RUN cd backend && npm install --omit=dev --package-lock=false --no-audit --no-fund
COPY --from=build /app/packages/backend/dist backend/dist
COPY --from=build /app/packages/game/dist game
COPY --chmod=755 container/healthcheck.mjs healthcheck.mjs
USER node
EXPOSE 8080
CMD ["node", "/app/backend/dist/main.js"]
