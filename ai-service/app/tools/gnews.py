"""
app/tools/gnews.py - GNews API integration.

Fetches news articles from GNews API v4 search endpoint.
Parameters:
- apikey: SecretStr passed in query parameter
- country: 'in' for Indian sources
- lang: 2-letter ISO 639-1 language code (e.g., 'hi', 'en')
- max: maximum results to fetch (up to 10 on free tier)
- q: search query. When a state or city is specified, it is placed in the query,
     and resolve_state() is deterministically applied to normalize state metadata.

Note: The GNews free tier is strictly intended for development/testing and returns
short snippets only (no full article text). Full text is never fetched or stored.
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app import db
from app.config import settings
from app.data.states import resolve_state
from app.schemas import SourceType
from app.tools.quota import check_and_increment_daily_quota

logger = logging.getLogger(__name__)

GNEWS_API_URL = "https://gnews.io/api/v4/search"


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=6),
    retry=retry_if_exception_type((httpx.RequestError, httpx.HTTPStatusError)),
    reraise=True,
)
async def _execute_gnews_request(client: httpx.AsyncClient, params: Dict[str, Any]) -> httpx.Response:
    resp = await client.get(GNEWS_API_URL, params=params)
    if resp.status_code in (500, 502, 503, 504):
        resp.raise_for_status()
    return resp


async def search_gnews(
    query: Optional[str] = None,
    country: str = "in",
    language: Optional[str] = None,
    state: Optional[str] = None,
    limit: int = 10,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Search GNews for Indian news articles.
    Returns:
        (articles, status) where status in ('ok', 'skipped', 'limit_reached', 'failed')
    """
    if not settings.enable_news_addons:
        return [], "skipped"

    if not settings.gnews_available:
        return [], "skipped"

    cache_key = hashlib.sha256(
        f"gnews:{query}:{country}:{language}:{state}".encode()
    ).hexdigest()
    cached = db.cache_get(cache_key, "gnews")
    if cached:
        logger.debug("GNews cache hit")
        return cached.get("results", [])[:limit], "ok"

    # Daily quota check
    allowed, current_count = check_and_increment_daily_quota("gnews", settings.gnews_daily_limit)
    if not allowed:
        return [], "limit_reached"

    # Put state in query per specification
    search_terms = []
    if query:
        search_terms.append(query.strip())
    if state and state.lower() != "national":
        search_terms.append(state.strip())

    q_param = " ".join(search_terms) if search_terms else "India"

    params: Dict[str, Any] = {
        "apikey": settings.gnews_api_key.get_secret_value(),
        "country": country,
        "q": q_param[:100],
        "max": min(limit, 10),
    }
    if language:
        params["lang"] = language[:2].lower()

    try:
        async with httpx.AsyncClient(timeout=settings.http_timeout) as client:
            resp = await _execute_gnews_request(client, params)
            if resp.status_code == 429:
                return [], "limit_reached"
            if not resp.is_success:
                logger.error("GNews API returned HTTP %d", resp.status_code)
                return [], "failed"

            data = resp.json()
    except httpx.HTTPStatusError as h_err:
        if h_err.response.status_code == 429:
            return [], "limit_reached"
        logger.error("GNews HTTP error: %s", type(h_err).__name__)
        return [], "failed"
    except Exception as exc:
        logger.error("GNews request failed: %s", type(exc).__name__)
        return [], "failed"

    raw_articles = data.get("articles", [])
    normalized: List[Dict[str, Any]] = []

    for item in raw_articles:
        url = item.get("url", "").strip()
        title = item.get("title", "").strip()
        if not url or not title:
            continue

        pub_dt = None
        pub_raw = item.get("publishedAt")
        if pub_raw:
            try:
                pub_dt = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
            except Exception:
                pass

        snippet = (item.get("description") or "").strip()[:500]
        outlet = item.get("source", {}).get("name", "GNews")

        resolved = resolve_state(title + " " + snippet) or (state if state and state != "national" else None)

        normalized.append(
            {
                "url": url,
                "image_url": item.get("image"),
                "title": title,
                "outlet": outlet,
                "published_at": pub_dt,
                "snippet": snippet,
                "source_type": "aggregator",
                "language": language[:2].lower() if language else "en",
                "state": resolved,
                "region_level": "state" if resolved else "national",
                "title_en": None,
            }
        )

    serialisable = [
        {**a, "published_at": str(a["published_at"]) if a["published_at"] else None}
        for a in normalized
    ]
    db.cache_set(cache_key, "gnews", serialisable)

    return normalized[:limit], "ok"

