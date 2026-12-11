"""
tests/test_news_addons.py - Tests for NewsData.io, GNews, quota tracking, cross-provider dedupe,
and backward-compatible scout extension.
"""

from unittest.mock import AsyncMock, patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.tools.quota import check_and_increment_daily_quota, reset_daily_quota
from app.tools.newsdata import search_newsdata
from app.tools.gnews import search_gnews


@pytest.fixture
def auth_client():
    client = TestClient(app)
    client.headers.update({"X-Internal-Token": settings.internal_service_token.get_secret_value()})
    return client


def test_health_includes_newsdata_and_gnews_booleans(auth_client):
    """Health endpoint must return newsdata_available and gnews_available as booleans only."""
    resp = auth_client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert "newsdata_available" in data
    assert "gnews_available" in data
    assert isinstance(data["newsdata_available"], bool)
    assert isinstance(data["gnews_available"], bool)
    # Ensure no secret key values leaked in response
    resp_text = resp.text
    for secret in ["key_value", "secret", "password", "mongodb+srv"]:
        assert secret not in resp_text.lower()


def test_missing_keys_shows_provider_skipped():
    """Missing NewsData or GNews key returns skipped status."""
    with patch.object(settings, "newsdata_api_key", None), patch.object(settings, "newsdata_available", False):
        import asyncio
        articles, status = asyncio.run(search_newsdata("test query"))
        assert articles == []
        assert status == "skipped"

    with patch.object(settings, "gnews_api_key", None), patch.object(settings, "gnews_available", False):
        import asyncio
        articles, status = asyncio.run(search_gnews("test query"))
        assert articles == []
        assert status == "skipped"


def test_daily_limit_returns_limit_reached():
    """When daily limit is reached, provider returns limit_reached."""
    reset_daily_quota("mock_provider")
    limit = 2

    allowed1, c1 = check_and_increment_daily_quota("mock_provider", limit)
    assert allowed1 is True
    assert c1 == 1

    allowed2, c2 = check_and_increment_daily_quota("mock_provider", limit)
    assert allowed2 is True
    assert c2 == 2

    # Third call exceeds limit
    allowed3, c3 = check_and_increment_daily_quota("mock_provider", limit)
    assert allowed3 is False
    assert c3 == 2


@pytest.mark.asyncio
async def test_newsdata_normalizes_language_and_state():
    """NewsData response normalizes into Article schema with language and state."""
    sample_response = {
        "status": "success",
        "results": [
            {
                "title": "लखनऊ में नए एक्सप्रेसवे का निर्माण शुरू",
                "link": "https://newsdata-source.com/article1",
                "source_id": "AmarUjala",
                "pubDate": "2024-11-04 10:00:00",
                "description": "उत्तर प्रदेश की राजधानी में बड़ा निर्माण कार्य प्रारंभ हुआ।",
                "language": "hindi",
            }
        ],
    }

    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.is_success = True
    mock_resp.json = lambda: sample_response

    with patch("app.tools.newsdata._execute_newsdata_request", return_value=mock_resp), \
         patch("app.config.settings.newsdata_available", True), \
         patch("app.config.settings.newsdata_api_key") as mock_key, \
         patch("app.db.cache_get", return_value=None), \
         patch("app.db.cache_set"):
        mock_key.get_secret_value.return_value = "dummy-newsdata-key"

        articles, status = await search_newsdata("Lucknow highway", state="Uttar Pradesh")
        assert status == "ok"
        assert len(articles) == 1
        art = articles[0]
        assert art["language"] == "hi"
        assert art["state"] == "Uttar Pradesh"
        assert art["outlet"] == "AmarUjala"
        assert "लखनऊ" in art["title"]


@pytest.mark.asyncio
async def test_gnews_normalizes_language_and_state():
    """GNews response normalizes into Article schema."""
    sample_response = {
        "totalArticles": 1,
        "articles": [
            {
                "title": "Bhubaneswar smart city project wins national recognition",
                "description": "Odisha capital achieves high ranking in national urban review.",
                "url": "https://gnews-source.com/article1",
                "publishedAt": "2024-11-04T08:30:00Z",
                "source": {"name": "The Hindu", "url": "https://thehindu.com"},
            }
        ],
    }

    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.is_success = True
    mock_resp.json = lambda: sample_response

    with patch("app.tools.gnews._execute_gnews_request", return_value=mock_resp), \
         patch("app.config.settings.gnews_available", True), \
         patch("app.config.settings.gnews_api_key") as mock_key, \
         patch("app.db.cache_get", return_value=None), \
         patch("app.db.cache_set"):
        mock_key.get_secret_value.return_value = "dummy-gnews-key"

        articles, status = await search_gnews("smart city", state="Odisha", language="en")
        assert status == "ok"
        assert len(articles) == 1
        art = articles[0]
        assert art["outlet"] == "The Hindu"
        assert art["state"] == "Odisha"
        assert art["language"] == "en"


def test_scout_kill_switch_equals_old_behavior(auth_client):
    """When ENABLE_NEWS_ADDONS=False, scout behaves strictly as legacy (returns List[Article])."""
    mock_guardian = [
        {
            "url": "https://guardian.com/story1",
            "title": "World climate update",
            "outlet": "Guardian",
            "published_at": None,
            "snippet": "Summary",
            "source_type": "wire",
            "language": "en",
        }
    ]

    with patch.object(settings, "enable_news_addons", False), \
         patch("app.routers.scout.search_guardian", AsyncMock(return_value=mock_guardian)), \
         patch("app.routers.scout.search_gdelt", AsyncMock(return_value=[])), \
         patch("app.routers.scout.search_newsdata", AsyncMock(return_value=([], "skipped"))), \
         patch("app.routers.scout.search_gnews", AsyncMock(return_value=([], "skipped"))), \
         patch("app.routers.scout.fetch_configured_feeds", AsyncMock(return_value=[])):

        resp = auth_client.post("/scout", json={"query": "climate", "limit": 5})
        assert resp.status_code == 200
        data = resp.json()
        # Old behavior: array of articles
        assert isinstance(data, list)
        assert len(data) == 1
        assert data[0]["url"] == "https://guardian.com/story1"


def test_scout_cross_provider_dedupe(auth_client):
    """Articles with identical normalized titles or identical URLs from different providers must be deduped."""
    prov1 = [
        {
            "url": "https://source1.com/news/123",
            "title": "India Launches New Solar Energy Initiative Across States",
            "outlet": "Outlet A",
            "snippet": "Details",
            "source_type": "wire",
            "language": "en",
        }
    ]
    prov2 = [
        {
            "url": "https://source2.com/news/456",
            # Identical title with minor punctuation difference
            "title": "India launches new solar energy initiative across states!",
            "outlet": "Outlet B",
            "snippet": "Same story covered by another wire",
            "source_type": "wire",
            "language": "en",
        }
    ]

    with patch("app.routers.scout.search_guardian", AsyncMock(return_value=prov1)), \
         patch("app.routers.scout.search_gdelt", AsyncMock(return_value=prov2)), \
         patch("app.routers.scout.fetch_configured_feeds", AsyncMock(return_value=[])), \
         patch("app.routers.scout.search_newsdata", AsyncMock(return_value=([], "skipped"))), \
         patch("app.routers.scout.search_gnews", AsyncMock(return_value=([], "skipped"))):

        resp = auth_client.post(
            "/scout",
            json={"query": "solar initiative", "sources": ["guardian", "gdelt"], "limit": 10, "detailed": True},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "articles" in data
        assert "provider_status" in data
        # Deduped to 1 article
        assert len(data["articles"]) == 1
