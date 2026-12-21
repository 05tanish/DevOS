FROM node:20-alpine AS context-prep
WORKDIR /ctx
COPY . .
RUN mkdir -p /app/backend && \
    if [ -f /ctx/backend/package.json ]; then \
      cp -a /ctx/backend/. /app/backend/; \
    else \
      cp -a /ctx/. /app/backend/; \
    fi && \
    rm -rf /app/backend/node_modules /app/backend/dist /app/backend/.env /app/backend/.env.*

FROM node:20-alpine

# Install OpenSSL and libc compatibility layer for Prisma
RUN apk add --no-cache openssl libc6-compat

WORKDIR /app/backend

# Install package dependencies
COPY --from=context-prep /app/backend/package*.json ./
RUN npm install --no-audit --no-fund

# Copy Prisma schemas and generate isolated clients
COPY --from=context-prep /app/backend/prisma ./prisma/
COPY --from=context-prep /app/backend/prisma-health ./prisma-health/
RUN npx prisma generate && npx prisma generate --schema=prisma-health/schema.prisma

# Copy the rest of the source code and compile TS
COPY --from=context-prep /app/backend/ ./
RUN npm run build && mkdir -p /app/backend/uploads /app/backend/private_uploads /home/node/.npm && chown -R node:node /app/backend /home/node/.npm

USER node

EXPOSE 8080

# Run schema migrations once as a release step, before starting application replicas.
CMD ["node", "dist/server.js"]
