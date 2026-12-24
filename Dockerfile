FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src/ ./src/

# Cuentas vinculadas (volumen)
RUN mkdir /data && chown node:node /data
ENV TOKKURI_DB=/data/tokkuri.db

# Sin root: el proceso solo necesita leer el código y hablar por red
USER node

# Node ejecuta el TypeScript directamente (quita los tipos): no hay build
CMD ["node", "src/index.ts"]
