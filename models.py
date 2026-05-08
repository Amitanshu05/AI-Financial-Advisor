"""
models.py — SQLAlchemy ORM model for the 'expenses' table.

Keep this file focused purely on table structure. No business logic here.
"""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


class ExpenseDB(Base):
    """
    Maps to the 'expenses' table in finance.db.

    Design notes:
    - We use SQLAlchemy 2.x style (Mapped + mapped_column) — it is type-safe
      and plays well with Pydantic because both use Python type annotations.
    - created_at uses datetime.now(timezone.utc) as the server-side default
      so every row gets a timezone-aware UTC timestamp automatically.
    - All category/payment_mode/transaction_type fields are plain Strings here.
      Enum constraints live in the Pydantic layer (CategoryEnum, etc.) which
      validates BEFORE we ever write to the DB — so the DB stays flexible.
    """

    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    payment_mode: Mapped[str] = mapped_column(String(50), nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(10), nullable=False)
    description: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    def __repr__(self) -> str:
        return (
            f"<ExpenseDB id={self.id} "
            f"amount={self.amount} {self.currency} "
            f"category={self.category!r}>"
        )