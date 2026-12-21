FROM node:20-alpine

# Install OpenSSL and libc compatibility layer for Prisma
RUN apk add --no-cache openssl libc6-compat

WORKDIR /app/backend

# Install package dependencies
COPY backend/package*.json ./
RUN npm install

# Copy Prisma schemas and generate isolated clients
COPY backend/prisma ./prisma/
COPY backend/prisma-health ./prisma-health/
RUN npx prisma generate && npx prisma generate --schema=prisma-health/schema.prisma

# Copy the rest of the source code and compile TS
COPY backend/ ./
RUN npm run build && mkdir -p /app/backend/uploads /app/backend/private_uploads && chown -R node:node /app/backend

USER node

EXPOSE 8080

# Run schema migrations once as a release step, before starting application replicas.
CMD ["node", "dist/server.js"]
