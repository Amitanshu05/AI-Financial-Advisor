"""
AI-Powered Wealth Strategy & Expense Engine
Step 1 (Migrated): FastAPI + google-genai SDK (Structured Output)

SDK change: google-generativeai  →  google-genai
Key change: Prompt-based JSON  →  response_schema (constrained decoding)

Run:
    uvicorn main:app --reload

Test:
    curl -X POST "http://127.0.0.1:8000/api/parse-expense" \
         -H "Content-Type: application/json" \
         -d '{"text": "Paid 1200 for electricity bill via UPI"}'
"""

import json
import logging
import os
from enum import Enum
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, status
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# 1. BOOTSTRAP
# ---------------------------------------------------------------------------

# 1. Pehle ensure karo ki .env load ho chuki hai
load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)
logger = logging.getLogger(__name__)

# 2. Key ko variable mein securely nikalo
my_key = os.getenv("GEMINI_API_KEY")

if not my_key and not os.getenv("GOOGLE_API_KEY"):
    raise RuntimeError(
        "Neither GEMINI_API_KEY nor GOOGLE_API_KEY is set. "
        "Add one to your .env file."
    )

# 3. Explicitly client ko key pakdao (No guessing game)
client = genai.Client(api_key=my_key)

# YAHAN CHANGE KIYA HAI: Model ko 2.5 pe set kar diya taaki quota error na aaye
MODEL = "gemini-2.5-flash"

# ---------------------------------------------------------------------------
# 2. PYDANTIC SCHEMAS
# ---------------------------------------------------------------------------

class CategoryEnum(str, Enum):
    FOOD = "Food"
    TRANSPORT = "Transport"
    RENT = "Rent"
    BILLS = "Bills"
    SHOPPING = "Shopping"
    INVESTMENT = "Investment"
    SALARY = "Salary"
    OTHER = "Other"


class PaymentModeEnum(str, Enum):
    CASH = "Cash"
    UPI = "UPI"
    CARD = "Card"
    BANK_TRANSFER = "Bank Transfer"


class ExpenseSchema(BaseModel):
    """
    The schema handed to Gemini's constrained decoder.
    Rules: ALL fields are required (no defaults).
    """
    amount: float
    currency: str
    category: CategoryEnum
    payment_mode: PaymentModeEnum
    transaction_type: Literal["Debit", "Credit"]
    description: str


# --- 2b. Request / Response models for the FastAPI layer ---

class ExpenseRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=1000)


class ParsedExpense(BaseModel):
    """
    Application-layer model. This is what the API client receives.
    """
    amount: float = Field(..., gt=0)
    currency: str = Field(default="INR")
    category: CategoryEnum
    payment_mode: PaymentModeEnum
    transaction_type: Literal["Debit", "Credit"]
    description: str = Field(..., min_length=3, max_length=200)


class ExpenseResponse(BaseModel):
    success: bool
    raw_input: str
    parsed: ParsedExpense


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
# 4. GEMINI CALL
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
    logger.info("Gemini response: %s", raw_text)

    try:
        return json.loads(raw_text)
    except json.JSONDecodeError as e:
        logger.error("Unexpected non-JSON from Gemini: %r | %s", raw_text, e)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"AI returned malformed JSON (unexpected): {raw_text!r}",
        )

# ---------------------------------------------------------------------------
# 5. FASTAPI APP & ENDPOINT
# ---------------------------------------------------------------------------

app = FastAPI(
    title="AI Wealth Strategy & Expense Engine",
    description="Step 1 (Migrated) — Structured NLP extraction via google-genai",
    version="0.2.0",
)


@app.post(
    "/api/parse-expense",
    response_model=ExpenseResponse,
    status_code=status.HTTP_200_OK,
    summary="Parse a natural language expense description",
    tags=["Expense Extraction"],
)
async def parse_expense(request: ExpenseRequest) -> ExpenseResponse:
    # Step 1: Get validated dict from Gemini
    raw_data = call_gemini(request.text)

    # Step 2: Pass through ParsedExpense for application validation
    try:
        parsed = ParsedExpense(**raw_data)
    except Exception as e:
        logger.error("ParsedExpense validation failed: %s | data: %s", e, raw_data)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Structured output failed application validation: {str(e)}",
        )

    return ExpenseResponse(
        success=True,
        raw_input=request.text,
        parsed=parsed,
    )


@app.get("/health", tags=["Meta"])
async def health():
    return {"status": "ok", "service": "AI Wealth Engine", "version": "0.2.0"}