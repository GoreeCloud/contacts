# Official Docker Library multi-architecture image index digests, verified 2026-12-01.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS web
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web/index.html ./
COPY web/public/ ./public/
COPY web/src/ ./src/
RUN npm test && npm run build && chmod -R a+rX dist

FROM python:3.13-slim-bookworm@sha256:f0fa218d5b06f9b9235024fa061cde2cb141f726de52134471053d2d9b5324a3
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY --from=web /build/web/dist/ /app/web/dist/
# Some computers keep new files private to their owner. The gateway runs as another user, so its code must be readable.
COPY --chmod=0644 server/serve.py /app/server/serve.py
RUN ["python3", "-c", "import os, sys; bad = [os.path.join(d, n) for d, ds, fs in os.walk('/app') for n in ds + fs if not os.stat(os.path.join(d, n)).st_mode & 4]; sys.exit('Not readable: ' + ', '.join(bad) if bad else 0)"]
USER 65532:65532
EXPOSE 8787
CMD ["python3", "/app/server/serve.py"]
