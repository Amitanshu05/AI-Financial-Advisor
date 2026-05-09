"""
AI-Powered Wealth Strategy & Expense Engine
Step 2: Persistence layer added (SQLite via SQLAlchemy)

Run:
    uvicorn main:app --reload

Test:
    curl -X POST "http://127.0.0.1:8000/api/parse-expense" \
         -H "Content-Type: application/json" \
         -d '{"text": "Paid 1200 for electricity bill via UPI"}'

    curl "http://127.0.0.1:8000/api/expenses"
"""

import json
import logging
import os
import re                                          # ← NEW: for markdown fence stripping
from datetime import datetime
from enum import Enum
from typing import Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

# ── DB imports ───────────────────────────────────────────────────────────────
from database import Base, SessionLocal, engine
from models import ExpenseDB
# ─────────────────────────────────────────────────────────────────────────────


# ---------------------------------------------------------------------------
# 1. BOOTSTRAP
# ---------------------------------------------------------------------------

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)
logger = logging.getLogger(__name__)

my_key = os.getenv("GEMINI_API_KEY")

if not my_key and not os.getenv("GOOGLE_API_KEY"):
    raise RuntimeError(
        "Neither GEMINI_API_KEY nor GOOGLE_API_KEY is set. "
        "Add one to your .env file."
    )

client = genai.Client(api_key=my_key)

MODEL = "gemini-2.5-flash"


# ---------------------------------------------------------------------------
# 2. PYDANTIC SCHEMAS
# ---------------------------------------------------------------------------

class CategoryEnum(str, Enum):
    FOOD       = "Food"
    TRANSPORT  = "Transport"
    RENT       = "Rent"
    BILLS      = "Bills"
    SHOPPING   = "Shopping"
    INVESTMENT = "Investment"
    SALARY     = "Salary"
    OTHER      = "Other"


class PaymentModeEnum(str, Enum):
    CASH          = "Cash"
    UPI           = "UPI"
    CARD          = "Card"
    BANK_TRANSFER = "Bank Transfer"


class ExpenseSchema(BaseModel):
    """Schema handed to Gemini's constrained decoder. All fields required."""
    amount:           float
    currency:         str
    category:         CategoryEnum
    payment_mode:     PaymentModeEnum
    transaction_type: Literal["Debit", "Credit"]
    description:      str


class ExpenseRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=1000)


class ParsedExpense(BaseModel):
    """Application-layer model returned to the API client."""
    amount:           float = Field(..., gt=0)
    currency:         str   = Field(default="INR")
    category:         CategoryEnum
    payment_mode:     PaymentModeEnum
    transaction_type: Literal["Debit", "Credit"]
    description:      str   = Field(..., min_length=3, max_length=200)


class ExpenseResponse(BaseModel):
    success:    bool
    raw_input:  str
    expense_id: int
    parsed:     ParsedExpense


class ExpenseOut(BaseModel):
    """
    Read schema for serializing ExpenseDB ORM objects into JSON responses.

    Why a dedicated schema instead of reusing ParsedExpense?
    - ParsedExpense is a *write* model: it validates incoming AI output and
      uses Enum types (CategoryEnum, PaymentModeEnum) for strict constraints.
    - ExpenseOut is a *read* model: it reflects exactly what is stored in the
      DB (plain strings) and adds the `id` field that only exists post-persist.
    Keeping them separate means the two concerns never bleed into each other.

    from_attributes = True (Pydantic v2) tells the model to read field values
    from ORM object attributes rather than expecting a plain dict — this is
    what makes `ExpenseOut.model_validate(db_row)` work seamlessly.
    """
    id:               int
    amount:           float
    currency:         str
    category:         str
    payment_mode:     str
    transaction_type: str
    description:      str
    created_at:       datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# 3. GENERATION CONFIG
# ---------------------------------------------------------------------------

GENERATION_CONFIG = types.GenerateContentConfig(
    temperature=0.0,
    max_output_tokens=300,
    response_mime_type="application/json",
    response_schema=ExpenseSchema,
    system_instruction=(
        "You are a financial transaction parser. "
        "Extract structured data from the user's natural language input.\n\n"
        "SEMANTIC RULES:\n"
        "- transaction_type: 'Debit' for payments/expenses/purchases; "
        "'Credit' for salary/income/refunds/received money.\n"
        "- category Food: restaurants, groceries, food delivery.\n"
        "- category Transport: cab, fuel, metro, bus, flight, train.\n"
        "- category Bills: electricity, internet, phone, subscriptions.\n"
        "- category Shopping: clothes, electronics, online orders.\n"
        "- category Investment: SIP, stocks, mutual funds, FD, crypto.\n"
        "- category Salary: salary credited, paycheck, monthly pay.\n"
        "- currency: use 'INR' if no currency is mentioned.\n"
        "- payment_mode: infer from context (UPI, Card, Cash, Bank Transfer). "
        "Default to 'Cash' if unknown.\n"
        "- description: a concise 5-8 word summary of the transaction."
    ),
)


# ---------------------------------------------------------------------------
# 4. GEMINI CALL  ←  UPDATED: robust 3-step JSON extraction
# ---------------------------------------------------------------------------

def call_gemini(user_text: str) -> dict:
    logger.info("Calling Gemini | model=%s | input=%r", MODEL, user_text)

    try:
        response = client.models.generate_content(
            model=MODEL,
            contents=user_text,
            config=GENERATION_CONFIG,
        )
    except APIError as e:
        logger.error("Gemini API error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI provider error: {e.message}",
        )
    except Exception as e:
        logger.error("Unexpected error calling Gemini: %s", e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unexpected AI provider error: {str(e)}",
        )

    raw_text = response.text
    logger.info("Gemini raw response: %s", raw_text)

    # ── Step 1: Direct parse — happy path (constrained decoding works) ────────
    try:
        return json.loads(raw_text)
    except json.JSONDecodeError:
        pass  # Fall through to cleanup logic

    # ── Step 2: Strip markdown fences ```json ... ``` or ``` ... ``` ──────────
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", raw_text)
    if fence_match:
        cleaned = fence_match.group(1).strip()
        logger.info("Extracted JSON from markdown fence: %s", cleaned)
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass  # Still broken — fall through

    # ── Step 3: Last resort — grab first { ... } block anywhere in string ─────
    brace_match = re.search(r"\{[\s\S]*\}", raw_text)
    if brace_match:
        cleaned = brace_match.group(0).strip()
        logger.info("Extracted JSON via brace search: %s", cleaned)
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

    # ── Step 4: All extraction attempts failed ────────────────────────────────
    logger.error("All JSON extraction attempts failed. Raw: %r", raw_text)
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Could not extract valid JSON from AI response. Please try rephrasing.",
    )


# ---------------------------------------------------------------------------
# 5. FASTAPI APP
# ---------------------------------------------------------------------------

app = FastAPI(
    title="AI Wealth Strategy & Expense Engine",
    description="Step 2 — Persistence layer (SQLite + SQLAlchemy)",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def create_tables() -> None:
    logger.info("Running Base.metadata.create_all() — ensuring tables exist.")
    Base.metadata.create_all(bind=engine)


def get_db():
    """
    FastAPI dependency that yields a SQLAlchemy session per request.

    The try/finally block guarantees the session is always closed, even if
    an exception bubbles up through the endpoint — preventing connection leaks.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 6. POST ENDPOINT — Parse & Persist  ←  UPDATED: amount validation added
# ---------------------------------------------------------------------------

@app.post(
    "/api/parse-expense",
    response_model=ExpenseResponse,
    status_code=status.HTTP_200_OK,
    summary="Parse a natural language expense description and persist it",
    tags=["Expense Extraction"],
)
async def parse_expense(
    request: ExpenseRequest,
    db: Session = Depends(get_db),
) -> ExpenseResponse:
    """
    Four-step flow:
      1. Gemini parses text → raw dict (with robust JSON extraction)
      2. Amount sanity check → reject zero/missing amounts early
      3. Pydantic validates dict → ParsedExpense (application rules)
      4. ParsedExpense → ExpenseDB → committed to SQLite
    """

    # ── Step 1: Gemini → raw dict (robust extraction) ────────────────────────
    raw_data = call_gemini(request.text)

    # ── Step 2: Amount sanity check BEFORE Pydantic ───────────────────────────
    # Gemini returns amount=0 or omits it when input has no number.
    # Catch this with a clean 400 — never write garbage to the DB.
    raw_amount = raw_data.get("amount")
    if not raw_amount or float(raw_amount) == 0:
        logger.warning("Rejected zero/missing amount | raw_data: %s", raw_data)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid amount (e.g., 'paid ₹500 for groceries').",
        )

    # ── Step 3: Pydantic validation ───────────────────────────────────────────
    try:
        parsed = ParsedExpense(**raw_data)
    except Exception as e:
        logger.error("ParsedExpense validation failed: %s | data: %s", e, raw_data)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Structured output failed application validation: {str(e)}",
        )

    # ── Step 4: Persist to database ───────────────────────────────────────────
    db_expense = ExpenseDB(
        amount=parsed.amount,
        currency=parsed.currency,
        category=parsed.category.value,
        payment_mode=parsed.payment_mode.value,
        transaction_type=parsed.transaction_type,
        description=parsed.description,
    )

    try:
        db.add(db_expense)
        db.commit()
        db.refresh(db_expense)
        logger.info("Saved ExpenseDB id=%s to database", db_expense.id)
    except Exception as e:
        db.rollback()
        logger.error("Database commit failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database write failed: {str(e)}",
        )

    return ExpenseResponse(
        success=True,
        raw_input=request.text,
        expense_id=db_expense.id,
        parsed=parsed,
    )


# ---------------------------------------------------------------------------
# 7. GET ENDPOINT — Fetch All Expenses
# ---------------------------------------------------------------------------

@app.get(
    "/api/expenses",
    response_model=list[ExpenseOut],
    status_code=status.HTTP_200_OK,
    summary="Retrieve all saved expenses, newest first",
    tags=["Expense Extraction"],
)
def get_expenses(db: Session = Depends(get_db)) -> list[ExpenseOut]:
    """
    Fetches every row from the 'expenses' table, ordered by id DESC so the
    most recently saved expense is always at index 0 of the response array.

    SQLAlchemy note: `.order_by(ExpenseDB.id.desc())` translates to
    `ORDER BY expenses.id DESC` — no raw SQL needed anywhere.

    Serialization note: Pydantic's `model_validate` with `from_attributes=True`
    (set in ExpenseOut.model_config) reads directly from ORM object attributes,
    so we never need to manually convert rows to dicts before returning them.
    FastAPI then serializes the list of ExpenseOut objects to JSON automatically.
    """
    rows = db.query(ExpenseDB).order_by(ExpenseDB.id.desc()).all()
    logger.info("GET /api/expenses — returning %d records", len(rows))
    return [ExpenseOut.model_validate(row) for row in rows]


# ---------------------------------------------------------------------------
# 8. HEALTH CHECK
# ---------------------------------------------------------------------------

@app.get("/health", tags=["Meta"])
async def health():
    return {"status": "ok", "service": "AI Wealth Engine", "version": "0.3.0"}