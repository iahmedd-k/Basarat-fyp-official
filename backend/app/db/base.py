import os

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.core.database_urls import async_database_url, sync_database_url

settings = get_settings()

# Supabase free databases have tight connection limits. Keep a small bounded
# pool; transaction-pooler-specific asyncpg options are applied automatically.
async_url, async_connect_args = async_database_url(settings.DATABASE_URL)
_engine_kwargs = {
    "echo": settings.DEBUG,
    "future": True,
    "pool_pre_ping": True,
    "pool_recycle": 1200,
    "connect_args": async_connect_args,
}
if not str(async_url).startswith("sqlite"):
    _engine_kwargs.update({
        "pool_size": 20,
        "max_overflow": 20,
        "pool_timeout": 15,
    })
if os.environ.get("ASYNC_DB_NULL_POOL", "true").lower() in {"1", "true", "yes"}:
    _engine_kwargs.pop("pool_size", None)
    _engine_kwargs.pop("max_overflow", None)
    _engine_kwargs.pop("pool_timeout", None)
    _engine_kwargs["poolclass"] = NullPool
engine = create_async_engine(async_url, **_engine_kwargs)
async_session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


# Sync engine (for Celery tasks) — lazy initialization
_sync_engine = None
_sync_session_factory = None


def get_sync_engine():
    """Lazy-init sync engine for Celery tasks."""
    global _sync_engine
    if _sync_engine is None:
        sync_url = sync_database_url(
            settings.DATABASE_URL, settings.DATABASE_URL_SYNC
        )
        engine_kwargs = {"future": True}
        if not sync_url.drivername.startswith("sqlite"):
            engine_kwargs.update({
                "pool_pre_ping": True,
                "pool_size": 2,
                "max_overflow": 0,
                "pool_recycle": 1200,
            })
        _sync_engine = create_engine(sync_url, **engine_kwargs)
    return _sync_engine


def get_sync_session_factory():
    """Lazy-init sync session factory for Celery tasks."""
    global _sync_session_factory
    if _sync_session_factory is None:
        _sync_session_factory = sessionmaker(bind=get_sync_engine())
    return _sync_session_factory


class Base(DeclarativeBase):
    pass
