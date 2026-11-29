"""FastAPI entrypoint for Worst-Case Air (security headers, rate limiting, pooling, SPA serving)."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import RequestResponseEndpoint

from app.config import ROOT_DIR, get_settings
from app.routers.simulate import router as simulate_router
from app.services.air_quality_service import close_http_client

settings = get_settings()

# Sliding-window per-IP rate limiter for /api/simulate (bounded to prevent memory exhaustion)
_request_buckets: dict[str, deque[float]] = defaultdict(deque)
_MAX_TRACKED_IPS = 2000


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage shared HTTP connection pool lifecycle."""
    yield
    await close_http_client()


app = FastAPI(
    title="Worst-Case Air API",
    version="0.1.0",
    description="Urban winter smog pre-mortem simulator grounded in deterministic PM2.5 physics.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.middleware("http")
async def security_and_rate_limit_middleware(
    request: Request,
    call_next: RequestResponseEndpoint,
) -> Response:
    """Enforce per-IP rate limits on simulation POSTs and attach standard security headers."""
    if request.url.path == "/api/simulate" and request.method == "POST":
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()

        # Evict oldest bucket if map exceeds bounded capacity
        if client_ip not in _request_buckets and len(_request_buckets) >= _MAX_TRACKED_IPS:
            oldest_ip = next(iter(_request_buckets))
            _request_buckets.pop(oldest_ip, None)

        bucket = _request_buckets[client_ip]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= settings.rate_limit_per_minute:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Please wait a minute before running more simulations."},
            )
        bucket.append(now)

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), camera=(), microphone=()")
    return response


app.include_router(simulate_router)

# Serve built Vite frontend when web/dist exists
WEB_DIST_DIR = ROOT_DIR / "web" / "dist"
if WEB_DIST_DIR.is_dir():
    assets_dir = WEB_DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = (WEB_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and WEB_DIST_DIR.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        return FileResponse(str(WEB_DIST_DIR / "index.html"))
