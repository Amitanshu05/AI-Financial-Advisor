"""
database.py — SQLAlchemy engine, session factory, and declarative base.

All other modules import from here. Nothing else should ever instantiate
its own engine or session.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------
# - check_same_thread=False is REQUIRED for SQLite when used with FastAPI,
#   because FastAPI runs each request in a separate thread by default and
#   SQLite's default setting forbids cross-thread connection sharing.
# - For a future migration to PostgreSQL, replace the URL here and remove
#   the connect_args dict — nothing else needs to change.
# ---------------------------------------------------------------------------

DATABASE_URL = "sqlite:///./finance.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)

# ---------------------------------------------------------------------------
# Session factory
# ---------------------------------------------------------------------------
# autocommit=False  → we control transactions explicitly (commit / rollback)
# autoflush=False   → SQLAlchemy won't flush pending changes before every
#                     query automatically; gives us fine-grained control.

SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
)

# ---------------------------------------------------------------------------
# Declarative base
# ---------------------------------------------------------------------------
# All SQLAlchemy models inherit from this Base so they are registered in
# Base.metadata — which is what create_all() iterates over at startup.

class Base(DeclarativeBase):
    pass