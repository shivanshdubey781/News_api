"""
tests/test_feeds.py - Tests for configured RSS feeds, feeds.yaml loading, and normalization.
"""

from unittest.mock import AsyncMock, patch
import pytest

from app.tools.rss import fetch_configured_feeds, fetch_rss, load_feeds_config


def test_load_feeds_config():
    feeds = load_feeds_config()
    assert isinstance(feeds, list)
    assert len(feeds) >= 7
    outlets = {f["outlet"] for f in feeds}
    assert "Amar Ujala" in outlets
    assert "Dainik Jagran" in outlets


@pytest.mark.asyncio
async def test_failed_feed_is_skipped_others_continue():
    # Mock fetch_rss to fail on first feed and succeed on second
    mock_responses = [
        Exception("Connection timeout"),
        [
            {
                "url": "https://example.com/item1",
                "title": "लखनऊ में विकास कार्यों की घोषणा",
                "outlet": "Amar Ujala",
                "published_at": None,
                "snippet": "विवरण",
                "source_type": "wire",
                "language": "hi",
                "state": "Uttar Pradesh",
                "region_level": "state",
            }
        ],
    ]

    with patch("app.tools.rss.load_feeds_config") as mock_cfg:
        mock_cfg.return_value = [
            {"outlet": "Feed1", "url": "https://fail.com/rss", "enabled": True, "language": "hi", "state": "national"},
            {"outlet": "Amar Ujala", "url": "https://pass.com/rss", "enabled": True, "language": "hi", "state": "Uttar Pradesh"},
        ]
        with patch("app.tools.rss.fetch_rss", side_effect=mock_responses):
            results = await fetch_configured_feeds(limit=10)
            # Failed feed skipped, second feed returned
            assert len(results) == 1
            assert results[0]["outlet"] == "Amar Ujala"
            assert results[0]["language"] == "hi"
            assert results[0]["state"] == "Uttar Pradesh"


@pytest.mark.asyncio
async def test_rss_normalizes_language_and_state():
    sample_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>Amar Ujala Hindi</title>
        <item>
          <title>ओडिशा में नई स्वास्थ्य योजना का शुभारंभ</title>
          <link>https://amarujala.com/news/123</link>
          <description>पूरी जानकारी पढ़ें</description>
        </item>
      </channel>
    </rss>""".encode("utf-8")

    with patch("httpx.AsyncClient.get") as mock_get:
        mock_resp = AsyncMock()
        mock_resp.status_code = 200
        mock_resp.content = sample_xml
        mock_resp.raise_for_status = lambda: None
        mock_get.return_value = mock_resp

        with patch("app.db.cache_get", return_value=None), patch("app.db.cache_set"):
            articles = await fetch_rss(
                "https://amarujala.com/rss/test.xml",
                feed_meta={
                    "outlet": "Amar Ujala",
                    "language": "hi",
                    "state": "national",
                    "region_level": "national",
                    "source_type": "wire",
                },
            )

            assert len(articles) == 1
            # "ओडिशा" in title resolves state to "Odisha"
            assert articles[0]["language"] == "hi"
            assert articles[0]["outlet"] == "Amar Ujala"
            assert articles[0]["state"] == "Odisha"
