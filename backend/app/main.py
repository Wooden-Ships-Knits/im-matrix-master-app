"""Dev Dashboard (formerly PDM) — API.

Serves the endpoints the existing React client calls (frontend/src/api.js) on
top of the v2 schema. The mapping between the client's field names and the
tables lives in repo.py.
"""
import logging
import re
import threading
from contextlib import asynccontextmanager
from pathlib import Path

import psycopg
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import photos
from .repo import StyleLocked
from .release_plan import auto as release_plan_auto
from .db import ping, pool
from .routers import auth as auth_routes
from .routers import (assistant, base_bodies, checklist, colors, computers, costing, downloads, im_sheet, master_data, matrix, meta, parameters, prototap, release_plan, reports, sales, spec,
                      styles, time_test, uploads)
from .settings import settings

log = logging.getLogger("im_master")


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool.open()
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    # The release plan's own timer (release_plan/auto.py), so the Blast
    # Planner's copy is never older than RELEASE_PLAN_SYNC_MINUTES.
    stop = threading.Event()
    release_plan_auto.start(stop)
    yield
    stop.set()
    pool.close()


app = FastAPI(title="Dev Dashboard", version="0.2.0", lifespan=lifespan)

# The season Matrix is 455KB of JSON raw and ~45KB gzipped, and it is fetched
# on every visit to the page. Compression here rather than only in nginx so
# the dev stack (vite proxy straight to uvicorn) behaves like production.
# minimum_size leaves the many tiny responses alone — compressing a 200-byte
# health check costs more than it saves.
# compresslevel 6, not the default 9: measured on the 455KB season Matrix,
# level 9 spends 10.4ms for 26KB and level 5 spends 2.7ms for 30KB. Level 6
# keeps nearly all the size win at a third of the CPU.
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=6)

# The client reads `error` from a failed response, not FastAPI's `detail`
# (frontend/src/api.js), so errors are reshaped to match rather than silently
# showing "Request failed (400)".


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})


@app.exception_handler(StyleLocked)
async def style_locked(request: Request, exc: StyleLocked):
    """The same answer as the database's lock, asked before the write."""
    return JSONResponse(status_code=423, content={"error": str(exc)})


@app.exception_handler(psycopg.Error)
async def database_error(request: Request, exc: psycopg.Error):
    """A locked style (migration 0055) is a 423 with the database's sentence.

    Raised by the database's own trigger, so every route that writes a style
    is covered without catching it itself. Anything else is still a 500.
    """
    if getattr(exc, "sqlstate", None) == "SL423":
        message = exc.diag.message_primary or "This style is locked."
        return JSONResponse(status_code=423, content={"error": message})
    raise exc


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(p) for p in first.get("loc", [])[1:])
    msg = first.get("msg", "Invalid request")
    return JSONResponse(status_code=422,
                        content={"error": f"{where}: {msg}" if where else msg})


app.include_router(auth_routes.router)
app.include_router(meta.router)
app.include_router(styles.router)
app.include_router(reports.router)
app.include_router(sales.router)
app.include_router(checklist.router)
app.include_router(matrix.router)
app.include_router(colors.router)
app.include_router(uploads.router)
app.include_router(release_plan.router)
app.include_router(costing.router)
app.include_router(spec.router)
app.include_router(im_sheet.router)
app.include_router(master_data.router)
app.include_router(assistant.router)
app.include_router(parameters.router)
app.include_router(base_bodies.router)
app.include_router(prototap.router)
app.include_router(time_test.router)
app.include_router(downloads.router)
app.include_router(computers.router)


# Four ways in, and only four. Signing in cannot need a token, or there
# would be no way to start; the health check is read by the dev banner before
# anybody has signed in, and by whatever is watching the container; and an
# installer is saved by the browser itself, which sends no token, so its
# address carries a signed ticket that the route checks (routers/downloads.py).
# The fourth is Photo Station's server asking about a ticket: the ticket and
# its verifier are what it shows instead (routers/computers.py).
OPEN_PATHS = ("/api/auth/", "/api/downloads/file/")
OPEN_EXACT = ("/api/health", "/api/computers/check")


@app.middleware("http")
async def guard_api(request: Request, call_next):
    """Nothing under /api/ answers without a token.

    Writing needs an operator's session. READING needs a token too — a
    person's, operator or guest, or one of the standing read-only tokens
    another system syncs with (settings.read_tokens).

    Applied as middleware rather than per route: a dependency has to be
    remembered on every new endpoint, and the one that gets forgotten is the
    one that matters.

    UNTIL 2 DEC 2026 THIS GUARDED WRITES ONLY, which left every GET on the
    internet-facing site answering in full to anyone who knew the hostname —
    the whole range, its photos, its prices and its sales — because the login
    screen protects the app and not the data behind it. The password was the
    only thing anybody had been asked for, and nothing had ever asked for it
    on a read.
    """
    from .auth import WRITERS, WRITE_METHODS, read, reader
    from .auth import time_test as is_time_test

    path = request.url.path
    guarded = (path.startswith("/api/")
               and not path.startswith(OPEN_PATHS)
               and path not in OPEN_EXACT)
    if guarded:
        sent = request.headers.get("authorization", "")
        token = sent.removeprefix("Bearer ").strip() or None
        # The time test's door (routers/time_test.py) opens to its own token
        # and to no other, a person's included; that token opens no other.
        if path.startswith("/api/time-test/"):
            if not is_time_test(token):
                return JSONResponse({"error": "Only the time test writes here"},
                                    status_code=401)
            return await call_next(request)
        writing = request.method in WRITE_METHODS
        role = read(token)
        if role is None:
            # A standing token reads, and does not write however it asks.
            # /api/v1 is for other systems, and answers in the shape they
            # were promised (docs/release-plan-api.md); the rest of /api
            # keeps the plain one the React client reads.
            v1 = path.startswith("/api/v1/")
            if reader(token) is None:
                if v1:
                    return JSONResponse({"error": {"code": "unauthorized",
                                                   "message": "A valid token is required."}},
                                        status_code=401)
                return JSONResponse(
                    {"error": "Sign in to make changes" if writing
                              else "Sign in to read this"},
                    status_code=401)
            if writing:
                if v1:
                    return JSONResponse({"error": {"code": "forbidden",
                                                   "message": "This token may only read."}},
                                        status_code=403)
                return JSONResponse(
                    {"error": "This token may only read"}, status_code=403)
        # WRITERS, not "is it the operator". Since migration 0049 there are
        # three signed-in roles and two of them are not called operator, so
        # reading the name refused every write dani and wayan made. WHICH of
        # the three may write WHAT is decided further in — see
        # auth.strip_sections, which the style routes apply.
        elif writing and role not in WRITERS:
            return JSONResponse(
                {"error": "Guests can look, but not change anything"},
                status_code=403)
    return await call_next(request)

# Photos. In production nginx proxies /uploads/ here (frontend/nginx.conf).
#
# One address, two stores (app/photos.py): with a bucket configured the
# bytes live in Cloud Storage and this hands the browser a signed link
# to fetch them straight from Google; without one they are on the
# uploads volume and served from here as they always were. The stored
# path is `/uploads/<name>` either way, so nothing else in the app —
# or in the database — knows which machine it is on.
if photos.on_gcs():
    @app.get("/uploads/{name:path}")
    def _photo(name: str):
        # A name carries folders — "f27/voyage-crew_red.jpg" for a
        # garment, "s27/colours/maui-v_khaki.jpg" for one colour of one
        # — since the imported photos are named for what they are and
        # two seasons can hold the same garment in the same colour.
        #
        # ANY DEPTH of them. It allowed exactly one folder, which was
        # every name there was until the SY-AV variant photos arrived a
        # folder deeper and every one of them 404ed: the bytes were in
        # the bucket, the row pointed at them, and this said no.
        #
        # Checked rather than trusted: no dot-dot, no leading slash,
        # nothing but the characters a slug is made of — and "+", which
        # joins the styles of a photo of several, the release plan's
        # doubles (s27/doubles/kate-…+mini-daisy-…-m0117-….jpg).
        if not re.fullmatch(r"[a-z0-9][a-z0-9._+-]*(/[a-z0-9][a-z0-9._+-]*)*",
                            name) or ".." in name:
            raise HTTPException(status_code=404, detail="No such photo")
        # no-store, said out loud. The link in this redirect dies in an
        # hour (photos.SIGNED_FOR), so a browser that keeps the REDIRECT
        # any longer goes on following it to a 400 from Google and shows
        # an empty frame. frontend/nginx.conf did exactly that to it —
        # stamped it immutable for a year along with everything else under
        # /uploads/ (12 Dec 2026). The photo itself is still cached: that
        # is Google's answer to the signed link, not this one.
        return RedirectResponse(photos.link(name), status_code=307,
                                headers={"Cache-Control": "no-store"})
else:
    app.mount("/uploads", StaticFiles(directory=settings.upload_dir),
              name="uploads")


@app.middleware("http")
async def _photo_cache(request: Request, call_next):
    """Photos are immutable — every upload gets a fresh random name — so the
    browser may keep them for ever, which matters when the Matrix layout
    shows 300 photos per season.

    Only a 200, which is a file off the uploads volume. A 307 to the bucket
    is NOT immutable — its link expires — and says no-store for itself
    above. This is the one place that header is set: nginx used to add its
    own to everything under /uploads/, the redirects included."""
    response = await call_next(request)
    if request.url.path.startswith("/uploads/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, immutable, max-age=31536000"
    return response


@app.get("/api/health")
def health():
    """Liveness plus database connectivity — strategy.md Phase 1 exit criteria."""
    try:
        ok = ping()
    except Exception as exc:  # noqa: BLE001 - report, don't crash the probe
        log.warning("health check failed: %s", exc)
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "unreachable", "detail": str(exc)},
        )
    return {"status": "ok",
            # Read by the banner at the top of every page. False on the VM, so
            # the banner renders nothing there — one that is always up is one
            # nobody reads.
            "dev": settings.app_dev,
            "database": "ok" if ok else "unreachable",
            "db_name": settings.postgres_db}
