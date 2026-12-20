# syntax=docker/dockerfile:1
# Build the browser bundle and install only production Node dependencies.
FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend ci --include=dev --no-audit --no-fund
COPY frontend/ ./frontend/
COPY shared/ ./shared/
ARG REACT_APP_ELEVENLABS_AGENT_ID
ARG REACT_APP_WHATSAPP_NUMBER
ARG REACT_APP_VOICE_ENABLED=true
ARG REACT_APP_WHATSAPP_ENABLED=true
ENV REACT_APP_API_URL=/api
RUN npm --prefix frontend run build
COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev --no-audit --no-fund

FROM python:3.12-slim-bookworm AS runtime
WORKDIR /app
ENV NODE_ENV=production PYTHONUTF8=1 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=5000
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libgcc-s1 libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY rag-service/requirements.txt /tmp/requirements.txt
RUN python -m pip install --no-cache-dir -r /tmp/requirements.txt && rm /tmp/requirements.txt
COPY --from=web /usr/local/bin/node /usr/local/bin/node
RUN groupadd --gid 10001 ev && useradd --uid 10001 --gid 10001 --create-home ev
COPY --chown=ev:ev backend/ ./backend/
COPY --from=web --chown=ev:ev /app/backend/node_modules ./backend/node_modules
COPY --from=web --chown=ev:ev /app/frontend/build ./frontend/build
COPY --chown=ev:ev rag-service/ ./rag-service/
COPY --chown=ev:ev shared/ ./shared/
COPY --chown=ev:ev scripts/ ./scripts/
USER ev
EXPOSE 5000
CMD ["node", "scripts/cloud-start.cjs"]
