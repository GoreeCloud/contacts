# Official Docker Library multi-architecture image index digests, verified 2026-12-01.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS web
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web/index.html web/vite.config.js web/sw.js ./
COPY web/public/ ./public/
COPY web/src/ ./src/
RUN npm test && npm run build

FROM python:3.13-slim-bookworm@sha256:f0fa218d5b06f9b9235024fa061cde2cb141f726de52134471053d2d9b5324a3
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY --from=web /build/web/dist/ /app/web/dist/
COPY server/serve.py /app/server/serve.py
# Some computers keep new files private to their owner, and the gateway runs as another user.
# COPY --chmod is no answer: some Docker versions give the new folder the file's mode too, and then nobody can enter it.
RUN chmod -R a+rX /app
USER 65532:65532
# Checked as the user that runs the gateway: every folder can be entered and every file read.
RUN ["python3", "-c", "import os, sys; ok = lambda p: os.access(p, os.R_OK | (os.X_OK if os.path.isdir(p) else 0)); bad = [p for d, ds, fs in os.walk('/app') for p in [d] + [os.path.join(d, n) for n in ds + fs] if not ok(p)]; sys.exit('Not readable: ' + ', '.join(bad) if bad or not os.path.isfile('/app/server/serve.py') else 0)"]
EXPOSE 8787
CMD ["python3", "/app/server/serve.py"]
