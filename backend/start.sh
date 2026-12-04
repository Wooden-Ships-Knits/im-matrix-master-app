#!/bin/sh
# The backend container's two processes (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3):
#   - the im2sf worker (python -m app.im2sf_worker) in the background, started again 5 s after it stops;
#   - uvicorn, the API, in the foreground: exec, so it receives the container's signals.
# The migrations run first, so neither starts on an old schema.
#
# Production: the image's CMD and docker-compose.yml run it as it is.
# Development (docker-compose.dev.yml): `sh /app/start.sh --reload`. The arguments go to uvicorn, so the API
# reloads on an edit; the worker does not: after changing it, `docker compose restart backend`.
set -e

alembic upgrade head

(
  while true; do
    python -m app.im2sf_worker || true
    echo "start.sh: the im2sf worker stopped; starting it again in 5 s" >&2
    sleep 5
  done
) &

exec uvicorn app.main:app --host 0.0.0.0 --port 8080 "$@"
