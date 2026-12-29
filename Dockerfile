# BLACK TECH NET - production container image.
# Runtime only - no build step, zero npm dependencies.
FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# Copy application
COPY package.json server.js ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts

# Persistent volume for SQLite database + uploaded files
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]
ENV DATA_DIR=/app/data

EXPOSE 3000
ENV PORT=3000 BASE_URL=http://localhost:3000 SEED_DEMO=false

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1

# Drop root privileges
USER node

CMD ["node", "server.js"]
