import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from rag_chain import ask_ev_question, get_assistant_status
from ev_advice import advice_knowledge
from ev_catalog import identify, CATALOG, context_for
from ev_conversation import list_intent


app = FastAPI(
    title="TataEV RAG Chatbot API",
    version="1.0.0"
)


# React frontend ko API call karne ki permission
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv(
        "RAG_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",") if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"]
)


class HistoryMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=1200)


class CatalogContext(BaseModel):
    version: int = Field(default=1, ge=1, le=1)
    category: str = Field(pattern="^(both|two_wheeler|four_wheeler)$")
    brands: list[str] = Field(default_factory=list, max_length=60)
    vehicle_subtype: str | None = Field(default=None, pattern='^(scooter|motorcycle)$')
    seen: list[str] = Field(default_factory=list, max_length=200)
    budget_inr: float | None = Field(default=None, ge=1000, le=100000000, allow_inf_nan=False)


class ChatRequest(BaseModel):
    catalog_context: CatalogContext | None = None
    message: str = Field(
        min_length=1,
        max_length=500
    )
    history: list[HistoryMessage] = Field(
        default_factory=list,
        max_length=10
    )

    @field_validator("message")
    @classmethod
    def nonempty_message(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be empty")
        return value.strip()


class ChatResponse(BaseModel):
    answer: str
    mode: str
    sources: list[str] = Field(default_factory=list)
    notice: str = ""
    catalog_context: dict | None = None


@app.get("/health")
def health_check():
    assistant = get_assistant_status()
    return {
        "status": "ok" if assistant["ready"] else "setup-required",
        "service": "TataEV Hybrid AI Assistant",
        **assistant,
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    question = request.message.strip()

    try:
        history = [item.model_dump() for item in request.history]
        guidance = advice_knowledge(question, history, identify, CATALOG) if list_intent(question)['kind'] != 'list' else None
        if guidance and (guidance.get('needs_clarification') or guidance.get('structured_buying')):
            # Keep the user's custom chain untouched. Model credentials are
            # unnecessary for preference questions and grounded buying shortlists.
            result = {"answer": guidance["advice_answer"], "mode": "catalog", "sources": guidance["sources"], "catalog_context": context_for(guidance)}
        else:
            result = ask_ev_question(question, history, request.catalog_context.model_dump() if request.catalog_context else None)

        return ChatResponse(
            answer=result["answer"],
            mode=result["mode"],
            sources=result["sources"],
            notice=result.get("notice", ""),
            catalog_context=result.get("catalog_context")
        )

    except Exception as error:
        print(f"Chat API error: {error}")

        error_text = str(error).lower()
        if "429" in error_text or "rate limit" in error_text:
            detail = "Mistral API rate limit reached. Thodi der baad retry karein."
        elif "401" in error_text or "unauthorized" in error_text:
            detail = "Mistral API key invalid hai. rag-service/.env check karein."
        elif "mistral_api_key" in error_text:
            detail = "MISTRAL_API_KEY rag-service/.env mein add karein."
        else:
            detail = "AI answer generate nahi kar paaya. RAG terminal ka error check karein."

        raise HTTPException(
            status_code=503,
            detail=detail
        )
