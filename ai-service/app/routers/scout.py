"""
routers/scout.py - POST /scout

Fetches news articles from multiple sources and normalises them.
Sources supported: "rss" (configured feeds), "newsdata", "gnews", "guardian", "gdelt",
"rss:<alias>", or a direct feed URL.
"""

from __future__ import annotations

import json
import logging
import re
import asyncio
from typing import Any, Dict, List, Set, Union

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app import db
from app.auth import require_internal_token
from app.config import settings
from app.data.states import resolve_state
from app.schemas import Article, ScoutRequest, ScoutResponse, SourceType
from app.tools.gdelt import search_gdelt
from app.tools.gnews import search_gnews
from app.tools.guardian import search_guardian
from app.tools.newsdata import search_newsdata
from app.tools.rss import KNOWN_FEEDS, fetch_configured_feeds, fetch_known_feed, fetch_rss

logger = logging.getLogger(__name__)
router = APIRouter(tags=["scout"], dependencies=[Depends(require_internal_token)])


def _normalize_title_for_dedupe(title: str) -> str:
    """Normalize headline string for fuzzy cross-outlet deduplication."""
    cleaned = re.sub(r"[^\w\s]", "", title.lower())
    return " ".join(cleaned.split())


async def _fetch_source(source: str, req: ScoutRequest, addons_enabled: bool):
    """Fetch one provider independently so a slow provider cannot block the rest."""
    if source == "guardian":
        raw = await search_guardian(req.query, country=req.country, limit=req.limit)
        return source, raw, "ok" if raw else "skipped"
    if source == "gdelt":
        raw = await search_gdelt(req.query, country=req.country, limit=req.limit)
        return source, raw, "ok" if raw else "skipped"
    if source == "rss":
        raw = await fetch_configured_feeds(
            query=req.query, state=req.state, language=req.language, limit=req.limit
        )
        return source, raw, "ok" if raw else "skipped"
    if source.startswith("rss:"):
        alias = source[4:]
        raw = await fetch_known_feed(alias, query=req.query, limit=req.limit) if alias in KNOWN_FEEDS else await fetch_rss(alias, query=req.query, limit=req.limit)
        return source, raw, "ok" if raw else "skipped"
    if source == "newsdata" and addons_enabled:
        raw, result = await search_newsdata(
            query=req.query, country=req.country or "in", language=req.language,
            state=req.state, limit=req.limit,
        )
        return source, raw, result
    if source == "gnews" and addons_enabled:
        raw, result = await search_gnews(
            query=req.query, country=req.country or "in", language=req.language,
            state=req.state, limit=req.limit,
        )
        return source, raw, result
    raw = await fetch_rss(source, query=req.query, limit=req.limit)
    return source, raw, "ok" if raw else "skipped"


@router.post("/scout", response_model=Union[ScoutResponse, List[Article]])
async def scout(req: ScoutRequest, response: Response) -> Union[ScoutResponse, List[Article]]:
    """
    Search multiple news sources for articles matching the query.
    Supports optional state and language filtering, and per-provider status tracking.
    """
    provider_status: Dict[str, str] = {}
    all_raw: List[Dict[str, Any]] = []

    addons_enabled = settings.enable_news_addons
    sources = req.sources or (["guardian", "gdelt", "rss", "newsdata", "gnews"] if addons_enabled else ["guardian", "gdelt"])

    # Independent providers run concurrently, so their individual timeouts do
    # not stack into minute-long requests.
    results = await asyncio.gather(
        *(asyncio.wait_for(_fetch_source(source, req, addons_enabled), timeout=4.0)
          for source in sources),
        return_exceptions=True,
    )
    for source, result in zip(sources, results):
        if isinstance(result, Exception):
            logger.error("Scout source '%s' failed: %s", source, type(result).__name__)
            provider_status[source] = "failed"
            continue
        result_source, raw, provider_result = result
        provider_status[result_source] = provider_result
        all_raw.extend(raw)

    # Always provide provider status in response header for observability
    response.headers["X-Provider-Status"] = json.dumps(provider_status)

    if not all_raw:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No articles found from any source for this query.",
        )

    # Dedupe across providers by URL hash AND normalized title
    seen_urls: Set[str] = set()
    seen_titles: Set[str] = set()
    articles: List[Article] = []

    from collections import defaultdict
    from itertools import zip_longest
    by_outlet = defaultdict(list)
    for item in all_raw:
        by_outlet[item.get("outlet", "unknown")].append(item)
    balanced = [a for row in zip_longest(*by_outlet.values()) for a in row if a]

    for raw in balanced:
        url = raw.get("url", "").strip()
        title = raw.get("title", "").strip()
        if not url or not title:
            continue

        u_hash = db.url_hash(url)
        t_norm = _normalize_title_for_dedupe(title)

        if u_hash in seen_urls or (t_norm and t_norm in seen_titles):
            continue

        seen_urls.add(u_hash)
        if t_norm:
            seen_titles.add(t_norm)

        # Source type mapping
        st_val = raw.get("source_type", "unknown")
        try:
            source_type_enum = SourceType(st_val)
        except Exception:
            source_type_enum = SourceType.unknown

        # Determine state
        art_state = raw.get("state") or resolve_state(title)

        art = Article(
            url=url,
            image_url=raw.get("image_url"),
            outlet=raw.get("outlet", "unknown"),
            title=title,
            published_at=raw.get("published_at"),
            source_type=source_type_enum,
            snippet=raw.get("snippet", ""),
            language=raw.get("language", "en"),
            state=art_state,
            region_level=raw.get("region_level", "state" if art_state else "national"),
            title_en=raw.get("title_en"),
        )
        articles.append(art)

        # Store browsed news in MongoDB (Rule 7: protect LLM quotas - do NOT embed into Chroma)
        try:
            db.insert_article(
                {
                    "url": art.url,
                    "outlet": art.outlet,
                    "title": art.title,
                    "published_at": art.published_at,
                    "source_type": art.source_type.value,
                    "snippet": art.snippet,
                    "language": art.language,
                    "state": art.state,
                    "region_level": art.region_level,
                }
            )
        except Exception:
            pass

        if len(articles) >= req.limit:
            break

    # Determine response format:
    wants_detailed = (
        req.detailed is True
        or (
            req.detailed is None
            and (
                req.state is not None
                or req.language is not None
                or any(s in ("newsdata", "gnews", "rss") for s in req.sources)
            )
        )
    )

    if wants_detailed:
        return ScoutResponse(articles=articles, provider_status=provider_status)

    return articles
