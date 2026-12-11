"""
app/tools/newsdata.py - NewsData.io integration.

Fetches real-time Indian news (national and regional) from NewsData.io /latest endpoint.
Real parameter names used per official documentation:
- apikey: SecretStr passed in header or query parameter
- country: 2-letter ISO country code (default 'in')
- language: ISO language code (e.g. 'hi', 'en', 'bn')
- q: search query keywords (max 512 chars)
- page: pagination string token

State parameter note:
NewsData.io provides a 'region' parameter (e.g. 'region=uttar pradesh'), but on the
free tier the 'region' parameter is restricted/paid and returns HTTP 422 if passed.
Therefore, on the free tier, when a state filter is requested, the state is placed
in the query string 'q' and deterministic matching via resolve_state() is applied
to returned article headlines and snippets.

Full article content is never logged or returned; only snippet/description is stored.
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app import db
from app.config import settings
from app.data.states import resolve_state
from app.schemas import SourceType
from app.tools.quota import check_and_increment_daily_quota

logger = logging.getLogger(__name__)

NEWSDATA_API_URL = "https://newsdata.io/api/1/latest"


def _map_language(lang_raw: Optional[str]) -> str:
    if not lang_raw:
        return "en"
    mapping = {
        "hindi": "hi",
        "english": "en",
        "bengali": "bn",
        "marathi": "mr",
        "tamil": "ta",
        "telugu": "te",
        "gujarati": "gu",
        "punjabi": "pa",
        "malayalam": "ml",
        "kannada": "kn",
        "odia": "or",
    }
    return mapping.get(lang_raw.lower(), lang_raw[:2].lower())


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=6),
    retry=retry_if_exception_type((httpx.RequestError, httpx.HTTPStatusError)),
    reraise=True,
)
async def _execute_newsdata_request(client: httpx.AsyncClient, params: Dict[str, Any]) -> httpx.Response:
    resp = await client.get(NEWSDATA_API_URL, params=params)
    if resp.status_code in (500, 502, 503, 504):
        resp.raise_for_status()
    return resp


async def search_newsdata(
    query: Optional[str] = None,
    country: str = "in",
    language: Optional[str] = None,
    state: Optional[str] = None,
    limit: int = 10,
    page: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Search NewsData.io for Indian news.
    Returns:
        (articles, status) where status in ('ok', 'skipped', 'limit_reached', 'failed')
    """
    if not settings.enable_news_addons:
        return [], "skipped"

    if not settings.newsdata_available:
        return [], "skipped"

    # Check cache first
    cache_key = hashlib.sha256(
        f"newsdata:{query}:{country}:{language}:{state}:{page}".encode()
    ).hexdigest()
    cached = db.cache_get(cache_key, "newsdata")
    if cached:
        logger.debug("NewsData cache hit")
        return cached.get("results", [])[:limit], "ok"

    # Check daily quota
    allowed, current_count = check_and_increment_daily_quota("newsdata", settings.newsdata_daily_limit)
    if not allowed:
        return [], "limit_reached"

    # Build query
    search_q = query.strip() if query else ""
    if state and state.lower() != "national":
        search_q = f"{search_q} {state}".strip() if search_q else state

    params: Dict[str, Any] = {
        "apikey": settings.newsdata_api_key.get_secret_value(),
        "country": country,
    }
    if search_q:
        params["q"] = search_q[:512]
    if language:
        params["language"] = language
    if page:
        params["page"] = page

    try:
        async with httpx.AsyncClient(timeout=settings.http_timeout) as client:
            resp = await _execute_newsdata_request(client, params)
            if resp.status_code == 429:
                return [], "limit_reached"
            if not resp.is_success:
                logger.error("NewsData API returned HTTP %d", resp.status_code)
                return [], "failed"

            data = resp.json()
    except httpx.HTTPStatusError as h_err:
        if h_err.response.status_code == 429:
            return [], "limit_reached"
        logger.error("NewsData HTTP error: %s", type(h_err).__name__)
        return [], "failed"
    except Exception as exc:
        logger.error("NewsData request failed: %s", type(exc).__name__)
        return [], "failed"

    raw_articles = data.get("results", [])
    normalized: List[Dict[str, Any]] = []

    for item in raw_articles:
        url = item.get("link", "").strip()
        title = item.get("title", "").strip()
        if not url or not title:
            continue

        pub_dt = None
        pub_raw = item.get("pubDate")
        if pub_raw:
            try:
                pub_dt = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
            except Exception:
                try:
                    from email.utils import parsedate_to_datetime
                    pub_dt = parsedate_to_datetime(pub_raw)
                except Exception:
                    pass

        # Protect quotas: store headline & snippet only, NEVER full article content
        snippet = item.get("description") or (item.get("content", "")[:300] if item.get("content") else "")
        snippet = snippet.strip()[:500] if snippet else ""

        # Language mapping
        lang_item = _map_language(item.get("language"))
        if language and lang_item != language:
            # If user requested a specific language and provider returns another, prefer requested
            lang_item = language

        # Resolve state from article content or requested state
        resolved = resolve_state(title + " " + snippet) or (state if state and state != "national" else None)

        normalized.append(
            {
                "url": url,
                "image_url": item.get("image_url"),
                "title": title,
                "outlet": item.get("source_id") or item.get("source_name") or "NewsData",
                "published_at": pub_dt,
                "snippet": snippet,
                "source_type": "wire",
                "language": lang_item,
                "state": resolved,
                "region_level": "state" if resolved else "national",
                "title_en": None,
            }
        )

    # Cache results
    serialisable = [
        {**a, "published_at": str(a["published_at"]) if a["published_at"] else None}
        for a in normalized
    ]
    db.cache_set(cache_key, "newsdata", serialisable)

    return normalized[:limit], "ok"

