FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg unzip ca-certificates fonts-noto fonts-noto-cjk fonts-noto-core \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Single-file encoder: local page + music embedded in encoder.js
COPY package.json encoder.js ./
RUN npm install --omit=dev --no-fund --no-audit \
    && npx @puppeteer/browsers install chrome-headless-shell@stable
# YOUTUBE_STREAM_KEY must be injected as a secret env var by the host. Never bake it in.
ENV HEALTH_PORT=8790
EXPOSE 8790
CMD ["node", "encoder.js"]
