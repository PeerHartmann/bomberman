# Image bomberman:local: backend, game page and controller in one image (spec 05, sections 2 and 5).
# Build by build.sh or start.sh from the repository root.

# Build stage: dev dependencies of backend, game and controller, then the build of all three.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/backend/package.json packages/backend/
COPY packages/game/package.json packages/game/
COPY packages/controller/package.json packages/controller/
RUN npm ci --workspace @bomberman/backend --workspace @bomberman/game --workspace @bomberman/controller
COPY packages/backend packages/backend
COPY packages/game packages/game
COPY packages/controller packages/controller
RUN npm run build --workspace @bomberman/backend \
 && npm run build --workspace @bomberman/game \
 && npm run build --workspace @bomberman/controller

# Runtime stage: production dependencies of backend, the build output, no sources and no dev tools.
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV PORT=8080 HOST=0.0.0.0 GAME_DIST_DIR=/app/game CONTROLLER_DIST_DIR=/app/controller
COPY packages/backend/package.json backend/package.json
# Not from the lock file: the runtime stage has no workspace layout. Only "ws" is a production dependency.
RUN cd backend && npm install --omit=dev --package-lock=false --no-audit --no-fund
COPY --from=build /app/packages/backend/dist backend/dist
COPY --from=build /app/packages/game/dist game
COPY --from=build /app/packages/controller/dist controller
COPY --chmod=755 container/healthcheck.mjs healthcheck.mjs
USER node
EXPOSE 8080
CMD ["node", "/app/backend/dist/main.js"]
