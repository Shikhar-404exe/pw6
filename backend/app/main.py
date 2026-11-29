"""FastAPI entrypoint for Worst-Case Air (API + rate limiting + built SPA serving)."""

from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import ROOT_DIR, get_settings
from app.routers.simulate import router as simulate_router

settings = get_settings()

app = FastAPI(
    title="Worst-Case Air API",
    version="0.1.0",
    description="Urban winter smog pre-mortem simulator grounded in deterministic PM2.5 physics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Simple sliding-window per-IP rate limiter for /api/simulate
_request_buckets: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path == "/api/simulate" and request.method == "POST":
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        bucket = _request_buckets[client_ip]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= settings.rate_limit_per_minute:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Please wait a minute before running more simulations."},
            )
        bucket.append(now)
    return await call_next(request)


app.include_router(simulate_router)

# Serve built Vite frontend when web/dist exists (single Cloud Run container deployment)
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
