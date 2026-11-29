from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api.v1.analyses import preview_router
from app.api.v1.analyses import router as analyses_router
from app.api.v1.auth import router as auth_router
from app.api.v1.files import router as files_router
from app.api.v1.tasks import router as tasks_router
from app.core.config import settings
from app.core.database import Base, async_engine
from app.models import Task


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Auto-create tables on startup (dev only – use Alembic in production)."""
    if settings.ENVIRONMENT != "production" and settings.DATABASE_URL.startswith("sqlite"):
        async with async_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    try:
        yield
    finally:
        await async_engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="ClearMate - AI Life Affairs Agent Platform",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)


# CORS
origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response

# V1 routes
app.include_router(auth_router, prefix="/api/v1")
app.include_router(tasks_router, prefix="/api/v1")
app.include_router(analyses_router, prefix="/api/v1")
app.include_router(preview_router, prefix="/api/v1")
app.include_router(files_router, prefix="/api/v1")


# Health check
@app.get("/health", tags=["health"])
async def health_check():
    return {"status": "ok", "version": settings.APP_VERSION}


@app.get("/ready", tags=["health"])
async def readiness():
    try:
        async with async_engine.connect() as connection:
            await connection.execute(select(Task.id).limit(1))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="数据库暂未就绪") from exc
    return {"status": "ok"}
