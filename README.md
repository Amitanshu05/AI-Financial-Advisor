# AI Wealth Engine (Backend)

A sophisticated financial tracking and strategy backend built with FastAPI, leveraging Gemini 2.5 Flash for natural language processing and SQLAlchemy for persistent data storage.

## The Vision
This project serves as the foundation of an Event-Driven Wealth Engine designed to bridge the gap between daily expense tracking and strategic financial planning. 

- Phase 1 (Current): Intelligent parsing of unstructured financial transactions using LLMs and structured database persistence.
- Phase 2 (Upcoming): Integrating an Event Arbitrage Engine (utilizing GDELT and FinBERT) to align personal capital deployment with global macroeconomic shifts.

## Tech Stack
- Framework: FastAPI
- Generative AI: Google Gemini 2.5 Flash (google-genai SDK)
- Database: SQLite with SQLAlchemy ORM
- Data Validation: Pydantic V2
- Configuration Management: python-dotenv

## Core Features
- Natural Language Parsing: Converts unstructured human text into strictly typed JSON formats.
- Two-Model Validation Architecture: Ensures strict data integrity by passing AI outputs through Pydantic schemas prior to database insertion.
- Persistence Layer: Full CRUD capabilities for transaction records.
- Modular Architecture: Clean separation of concerns across database configuration, ORM models, and routing logic.

## Getting Started

1. Clone the repository:
   git clone <https://github.com/Amitanshu05/AI-Financial-Advisor.git>

2. Install dependencies:
   pip install -r requirements.txt

3. Environment Setup:
   Create a `.env` file in the root directory and add your API credentials:
   GEMINI_API_KEY=your_api_key_here

4. Run the server:
   uvicorn main:app --reload

## API Endpoints
- POST /api/parse-expense : Accepts raw text, returns validated transaction data, and commits to the database.
- GET /api/expenses : Retrieves all saved transactions ordered chronologically (newest first).
- GET /health : System health check and status verification.