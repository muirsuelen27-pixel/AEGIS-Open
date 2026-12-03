FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY pyproject.toml README.md ./
COPY src/ src/
RUN pip install --no-cache-dir . && useradd --uid 10001 --create-home aegis \
    && mkdir -p /data && chown aegis:aegis /data
COPY --from=frontend /build/dist /app/frontend/dist
USER aegis
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"
CMD ["python", "-m", "aegis.web", "--host", "0.0.0.0", "--database", "/data/aegis.sqlite3", "--encryption-key", "/run/secrets/aegis-storage-key"]
