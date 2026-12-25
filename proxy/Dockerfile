# Build from repo root (proxy imports ../src):
#   docker build -f proxy/Dockerfile -t roku-hls-proxy .
#   docker compose -f proxy/docker-compose.yml up -d --build

FROM node:24-trixie-slim

# Chromium runtime deps for Puppeteer-bundled Chrome
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        ffmpeg \
        fonts-liberation \
        libasound2t64 \
        libatk-bridge2.0-0t64 \
        libatk1.0-0t64 \
        libcairo2 \
        libcups2t64 \
        libdbus-1-3 \
        libdrm2 \
        libgbm1 \
        libglib2.0-0t64 \
        libgtk-3-0t64 \
        libnspr4 \
        libnss3 \
        libpango-1.0-0 \
        libx11-6 \
        libxcb1 \
        libxcomposite1 \
        libxdamage1 \
        libxext6 \
        libxfixes3 \
        libxkbcommon0 \
        libxrandr2 \
        wget \
        xdg-utils \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install proxy dependencies (Puppeteer downloads Chrome during npm ci)
COPY proxy/package.json proxy/package-lock.json ./proxy/
WORKDIR /app/proxy
# Chrome goes where the node user can read it; npm isn't needed at run time
ENV PUPPETEER_CACHE_DIR=/opt/puppeteer
RUN npm ci --omit=dev \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /root/.npm

# App source: proxy + shared src modules it imports
WORKDIR /app
COPY proxy/ ./proxy/
COPY src/ ./src/

# ESM ignores NODE_PATH. Shared imports like src/puppeteer-config.js resolve
# packages from /app/node_modules, while npm ci installed under /app/proxy.
RUN ln -sfn /app/proxy/node_modules /app/node_modules

ENV NODE_ENV=production
ENV PROXY_HEADLESS=true
ENV PORT=8787
# Override at runtime to your LAN IP:port clients use
ENV PROXY_HOST=192.168.1.50:8787

WORKDIR /app/proxy
# Chrome and ffmpeg open pages and streams from sites nobody vouches for: not as root
USER node
EXPOSE 8787

# Do not use --env-file here; compose/env injects vars
CMD ["node", "advanced-proxy.js"]
