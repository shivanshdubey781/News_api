"""
routers/ask.py — POST /ask

Runs the LangGraph agent against the investigation's knowledge base.
Supports both JSON response and SSE streaming (stream=true).
"""

from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sse_starlette.sse import EventSourceResponse

from app.agent import run_agent, stream_agent
from app.auth import require_internal_token
from app.schemas import AskRequest, AskResponse

logger = logging.getLogger(__name__)
router = APIRouter(tags=["ask"], dependencies=[Depends(require_internal_token)])


@router.get("/history/{investigation_id}")
async def get_investigation_history(investigation_id: str):
    """
    Retrieve LangChain research and chat history for a specific case/investigation or all cases.
    Stored in MongoDB for model fine-tuning and student review.
    """
    try:
        from app.db import chat_history_col
        query = {}
        if investigation_id and investigation_id not in ("all", "*"):
            query = {"$or": [{"investigation_id": investigation_id}, {"investigation_id": "global"}]}
        docs = list(chat_history_col().find(query).sort("created_at", -1).limit(40))
        results = []
        for d in docs:
            results.append({
                "id": str(d.get("_id")),
                "investigation_id": d.get("investigation_id", "global"),
                "question": d.get("question", ""),
                "answer": d.get("answer", ""),
                "citations": d.get("citations", []),
                "created_at": d.get("created_at").isoformat() if d.get("created_at") else "",
            })
        return results
    except Exception as exc:
        logger.error("Failed to fetch chat history: %s", exc)
        return []


@router.post("/ask")
async def ask(req: AskRequest, request: Request):
    """
    Answer a question grounded in the investigation's ingested articles.
    Set stream=true for Server-Sent Events streaming.
    """
    if req.stream:
        return EventSourceResponse(
            _sse_generator(req.investigation_id, req.question, req.source_articles),
            media_type="text/event-stream",
        )

    try:
        response: AskResponse = await run_agent(req.investigation_id, req.question, req.source_articles)
        try:
            from app.db import log_chat_interaction
            log_chat_interaction(
                investigation_id=req.investigation_id,
                question=req.question,
                answer=response.answer,
                citations=[c.model_dump() for c in response.citations],
                metadata={"stream": False, "model": "openai/gpt-oss-120b"},
            )
        except Exception as log_err:
            logger.warning("Failed to log chat interaction: %s", log_err)
        return response
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        )
    except Exception as exc:
        logger.error("Agent failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Agent error. Please try again later.",
        )


async def _sse_generator(investigation_id: str, question: str, source_articles=None):
    """Yield SSE events from the streaming agent formatted for the mobile client."""
    accumulated = []
    try:
        async for chunk in stream_agent(investigation_id, question, source_articles):
            accumulated.append(chunk)
            yield {"data": json.dumps({"token": chunk})}

        full_answer = "".join(accumulated)

        # Retrieve any supporting citations
        citations_data = []
        if source_articles:
            citations_data = [{"url": a.url, "outlet": a.outlet, "published_at": str(a.published_at or "")}
                              for a in source_articles]
        else:
            try:
                from app.rag.retriever import docs_to_citations, retrieve
                docs = retrieve(question, investigation_id=investigation_id, k=5)
                citations_data = [c.model_dump() for c in docs_to_citations(docs)]
            except Exception as cit_err:
                logger.warning("Citations lookup failed: %s", type(cit_err).__name__)
        citations_data = list({c["url"]: c for c in citations_data}.values())

        # Store in MongoDB chat history for model training and dataset preservation
        try:
            from app.db import log_chat_interaction
            log_chat_interaction(
                investigation_id=investigation_id,
                question=question,
                answer=full_answer,
                citations=citations_data,
                metadata={"stream": True, "model": "openai/gpt-oss-120b"},
            )
        except Exception as log_err:
            logger.warning("Failed to log chat interaction: %s", log_err)

        yield {"data": json.dumps({"done": True, "citations": citations_data})}
    except Exception as exc:
        logger.error("Stream agent failed: %s", type(exc).__name__)
        yield {"event": "error", "data": json.dumps({"detail": "Stream error."})}

