FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app

# Install dependency produksi terlebih dahulu agar layer cache efektif.
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
  || npm install --omit=dev --no-audit --no-fund

COPY src ./src

# Jalankan sebagai user non-root bawaan image Node.
USER node

EXPOSE 3000
CMD ["node", "src/server.js"]
