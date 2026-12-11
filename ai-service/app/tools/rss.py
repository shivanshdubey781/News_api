"""
tools/rss.py — RSS feed fetcher using feedparser + httpx.

Returns a list of Article-compatible dicts.
Respects the query_cache (1-hour TTL in MongoDB).
"""

from __future__ import annotations

import hashlib
import logging
from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

import feedparser
import httpx
import yaml

from app import db
from app.config import settings
from app.data.states import resolve_state
from app.schemas import Article, SourceType

logger = logging.getLogger(__name__)

USER_AGENT = (
    "NewsInvestigatorBot/1.0 (mass-comm research tool; "
    "contact: newsbot@example.com)"
)

FEEDS_YAML_PATH = Path(__file__).resolve().parent / "feeds.yaml"


def load_feeds_config() -> List[Dict[str, Any]]:
    """Load feed definitions from feeds.yaml."""
    if not FEEDS_YAML_PATH.exists():
        return []
    try:
        with open(FEEDS_YAML_PATH, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
            return data.get("feeds", [])
    except Exception as exc:
        logger.error("Failed to load feeds.yaml: %s", type(exc).__name__)
        return []


# Well-known RSS endpoints keyed by a short alias
KNOWN_FEEDS: Dict[str, str] = {
    "bbc": "https://feeds.bbci.co.uk/news/rss.xml",
    "reuters": "https://feeds.reuters.com/reuters/topNews",
    "guardian": "https://www.theguardian.com/world/rss",
    "aljazeera": "https://www.aljazeera.com/xml/rss/all.xml",
    "ap": "https://rsshub.app/apnews/topics/apf-topnews",
}


async def fetch_rss(
    feed_url: str,
    query: Optional[str] = None,
    limit: int = 10,
    feed_meta: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Fetch an RSS feed and return article dicts.
    Results are cached for 1 hour to preserve free API quotas.
    """
    cache_key = hashlib.sha256(f"rss:{feed_url}:{query or ''}".encode()).hexdigest()
    cached = db.cache_get(cache_key, "rss")
    if cached:
        logger.debug("RSS cache hit: %s", feed_url)
        return cached["results"][:limit]

    try:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout,
            headers={"User-Agent": USER_AGENT},
            follow_redirects=True,
        ) as client:
            resp = await client.get(feed_url)
            resp.raise_for_status()
            content = resp.content
    except Exception as exc:
        logger.error("RSS fetch failed for %s: %s", feed_url, type(exc).__name__)
        return []

    parsed = feedparser.parse(content)
    articles = []
    meta = feed_meta or {}

    for entry in parsed.entries:
        pub_dt = None
        if hasattr(entry, "published"):
            try:
                pub_dt = parsedate_to_datetime(entry.published)
            except Exception:
                pass

        outlet = meta.get("outlet") or parsed.feed.get("title", "Unknown")
        title = entry.get("title", "")
        url = entry.get("link", "")

        if not url:
            continue

        # Optional: filter by query keyword (simple substring match)
        if query:
            haystack = (title + " " + entry.get("summary", "")).lower()
            if query.lower() not in haystack:
                continue

        # Determine state: from feed metadata or via deterministic resolve_state()
        feed_state = meta.get("state")
        article_state = feed_state if feed_state and feed_state != "national" else resolve_state(title)

        articles.append(
            {
                "url": url,
                "title": title,
                "image_url": next((m.get("url") for m in entry.get("media_content", [])
                                   if m.get("url")), None),
                "outlet": outlet,
                "published_at": pub_dt,
                "snippet": entry.get("summary", "")[:500],
                "source_type": meta.get("source_type", "aggregator"),
                "language": meta.get("language", "en"),
                "state": article_state,
                "region_level": meta.get("region_level", "national" if not article_state else "state"),
                "title_en": None,
            }
        )

    # Cache raw results (convert datetime to str for JSON-compat)
    serialisable = [
        {**a, "published_at": str(a["published_at"]) if a["published_at"] else None}
        for a in articles
    ]
    db.cache_set(cache_key, "rss", serialisable)

    return articles[:limit]


async def fetch_configured_feeds(
    query: Optional[str] = None,
    state: Optional[str] = None,
    language: Optional[str] = None,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """
    Fetch articles from all enabled feeds in feeds.yaml.
    Filters by state or language if specified.
    A failed or empty feed is skipped while the rest continue.
    """
    feeds = load_feeds_config()
    all_articles: List[Dict[str, Any]] = []

    for feed in feeds:
        if not feed.get("enabled", True):
            continue

        feed_state = feed.get("state", "national")
        feed_lang = feed.get("language", "hi")

        if language and feed_lang.lower() != language.lower():
            continue

        # If a specific state is requested, allow matching state feeds or national feeds
        if state and feed_state != "national" and feed_state.lower() != state.lower():
            continue

        try:
            articles = await fetch_rss(
                feed_url=feed["url"],
                query=query,
                limit=limit,
                feed_meta=feed,
            )
            # If state filter was requested on national feed, filter articles by resolved state
            if state and feed_state == "national":
                articles = [a for a in articles if a.get("state", "").lower() == state.lower()]

            all_articles.extend(articles)
        except Exception as exc:
            logger.error("Configured feed '%s' failed: %s", feed.get("outlet"), type(exc).__name__)
            continue

    return all_articles[:limit]


async def fetch_known_feed(
    alias: str,
    query: Optional[str] = None,
    limit: int = 10,
) -> List[Dict]:
    url = KNOWN_FEEDS.get(alias.lower())
    if not url:
        logger.warning("Unknown RSS alias: %s", alias)
        return []
    return await fetch_rss(url, query=query, limit=limit)

