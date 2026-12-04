FROM node:20-alpine

# Install OpenSSL and libc compatibility layer for Prisma
RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

# Install package dependencies
COPY package*.json ./
RUN npm install

# Copy Prisma schemas and generate isolated clients
COPY prisma ./prisma/
COPY prisma-health ./prisma-health/
RUN npx prisma generate && npx prisma generate --schema=prisma-health/schema.prisma

# Copy the rest of the source code and compile TS
COPY . .
RUN npm run build && mkdir -p /app/uploads /app/private_uploads && chown -R node:node /app

USER node

EXPOSE 8080

# Run prisma migrations safely on start and then start the server
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
