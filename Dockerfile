FROM node:22-bookworm-slim AS ui
WORKDIR /build
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/index.html web/tsconfig.json web/vite.config.ts ./
COPY web/src/ ./src/
RUN npm run build
FROM python:3.14-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/*.py ./backend/
COPY --from=ui /build/dist ./web/dist
ENV PACT_DB=/data/pact.sqlite
RUN mkdir /data && chown 10001:10001 /data
USER 10001
ENV PORT=8000
CMD ["sh","-c","exec python -m uvicorn backend.app:app --host 0.0.0.0 --port $PORT --workers 1"]
