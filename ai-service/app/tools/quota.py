"""
app/tools/quota.py - Per-provider daily quota counter in MongoDB with in-memory fallback.

Tracks API calls made to external news APIs (NewsData.io, GNews) to protect free-tier quotas.
Returns whether a request is allowed or if the daily limit has been reached.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Dict, Optional, Tuple

logger = logging.getLogger(__name__)

# In-memory quota fallback for offline test environments or when MongoDB is unavailable
_IN_MEMORY_QUOTA: Dict[str, int] = {}


def _get_today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def check_and_increment_daily_quota(provider: str, limit: int) -> Tuple[bool, int]:
    """
    Check if a provider is within its daily limit for the current UTC date.
    If count < limit:
        Increments usage and returns (True, new_count).
    If count >= limit:
        Does NOT increment; returns (False, current_count).
    """
    today = _get_today_str()
    doc_id = f"{provider}:{today}"

    # Try MongoDB first
    try:
        from app.db import get_db

        col = get_db()["provider_quota"]
        existing = col.find_one({"_id": doc_id})
        current_count = existing.get("count", 0) if existing else 0

        if current_count >= limit:
            logger.warning("Daily quota reached for %s: %d/%d", provider, current_count, limit)
            return False, current_count

        # Atomically increment
        updated = col.find_one_and_update(
            {"_id": doc_id},
            {
                "$inc": {"count": 1},
                "$setOnInsert": {
                    "provider": provider,
                    "date": today,
                    "created_at": datetime.now(timezone.utc),
                },
            },
            upsert=True,
            return_document=True,
        )
        new_count = updated.get("count", current_count + 1)
        return True, new_count

    except Exception as exc:
        logger.debug("MongoDB quota check falling back to in-memory: %s", type(exc).__name__)
        # Fallback to in-memory counter
        current = _IN_MEMORY_QUOTA.get(doc_id, 0)
        if current >= limit:
            return False, current
        _IN_MEMORY_QUOTA[doc_id] = current + 1
        return True, _IN_MEMORY_QUOTA[doc_id]


def reset_daily_quota(provider: str) -> None:
    """Reset quota for testing."""
    today = _get_today_str()
    doc_id = f"{provider}:{today}"
    _IN_MEMORY_QUOTA.pop(doc_id, None)
    try:
        from app.db import get_db

        get_db()["provider_quota"].delete_one({"_id": doc_id})
    except Exception:
        pass

