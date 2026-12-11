'use strict';

const express = require('express');
const router = express.Router();
const fixtures = require('../mock/fixtures');
const { scoutNews, normalizeArticle } = require('../lib/scout');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8011';
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || '';
const GUARDIAN_API_KEY = process.env.GUARDIAN_API_KEY || '';

// In-memory cache for live fetched articles so /:id works
const liveArticleCache = new Map();
const newsResponseCache = new Map();
const NEWS_CACHE_TTL_MS = 2 * 60 * 1000;
const NEWS_STALE_TTL_MS = 15 * 60 * 1000;

function sendCachedNews(res, key, articles) {
  if (!Array.isArray(articles) || articles.length === 0) {
    return res.status(502).json({ error: 'News providers returned no articles. Please retry.' });
  }
  if (newsResponseCache.size >= 200) {
    newsResponseCache.delete(newsResponseCache.keys().next().value);
  }
  const now = Date.now();
  newsResponseCache.set(key, {
    expiresAt: now + NEWS_CACHE_TTL_MS,
    staleUntil: now + NEWS_STALE_TTL_MS,
    articles,
  });
  res.setHeader('Cache-Control', 'public, max-age=60');
  return res.json(articles);
}

function isRecentNews(date, maxAgeDays = 7) {
  if (!date) return true;
  const published = Date.parse(date);
  return !Number.isFinite(published) || Date.now() - published <= maxAgeDays * 86400000;
}

function isToday(isoDate) {
  if (!isoDate) return true;
  const pub = new Date(isoDate).getTime();
  const now = Date.now();
  const diffHours = (now - pub) / (1000 * 60 * 60);
  return diffHours >= -2 && diffHours <= 48;
}

function sanitizeErrorMessage(err) {
  const msg = String(err?.message || err || 'Unknown error');
  return msg.replace(/(api-key|apikey|token|key)=[^&\s]+/gi, '$1=[REDACTED]');
}

// GET /api/news
router.get('/', async (req, res) => {
  const { q, topic, country, outlet, sourceType, tab, page = 0, limit = 20 } = req.query;

  // Mock mode only: return fixture articles normalized with headline and summary
  if (req.isMock) {
    let result = fixtures.articles.filter((a) => isToday(a.publishedAt));
    if (q) {
      const lower = q.toLowerCase();
      result = result.filter(
        (a) =>
          (a.title || '').toLowerCase().includes(lower) ||
          (a.snippet || '').toLowerCase().includes(lower)
      );
    }
    if (outlet) {
      result = result.filter((a) => a.outlet.toLowerCase() === outlet.toLowerCase());
    }
    if (sourceType) {
      result = result.filter((a) => a.sourceType === sourceType);
    }
    return res.json(result.map(normalizeArticle));
  }

  const cacheKey = JSON.stringify({ q, topic, country, outlet, sourceType, tab, page, limit });
  const cachedResponse = newsResponseCache.get(cacheKey);
  if (cachedResponse && cachedResponse.expiresAt > Date.now() && cachedResponse.articles.length > 0) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.json(cachedResponse.articles);
  }
  const staleArticles =
    cachedResponse && cachedResponse.staleUntil > Date.now() && cachedResponse.articles.length > 0
      ? cachedResponse.articles
      : null;

  const isIndia = tab === 'india' || topic?.toLowerCase() === 'india' || country === 'india' || country === 'in';

  if (isIndia) {
    try {
      const section = topic && topic.toLowerCase() !== 'india' ? topic : '';
      const searchQuery = [q, section].filter(Boolean).join(' ');
      const batch = await scoutNews(searchQuery, true);
      res.setHeader('X-Provider-Status', JSON.stringify(batch.providerStatus));
      const articles = batch.articles.map(normalizeArticle);
      if (articles.length > 0) {
        articles.forEach((a) => liveArticleCache.set(a.id, a));
        const size = Math.min(Math.max(Number(limit) || 10, 1), 50);
        const start = Math.max(Number(page) || 0, 0) * size;
        const paged = articles.slice(start, start + size);
        if (paged.length > 0) {
          return sendCachedNews(res, cacheKey, paged);
        }
      }
      console.warn('[news] Indian AI scout returned 0 articles');
    } catch (err) {
      console.warn('[news] Indian AI scout failed:', sanitizeErrorMessage(err));
    }
    if (staleArticles?.length) {
      res.setHeader('X-Cache', 'STALE');
      return res.json(staleArticles);
    }
    return res.status(502).json({ error: 'Indian news providers are unavailable. Please retry.' });
  }

  // 2. If GUARDIAN_API_KEY is available, fetch live news
  if (GUARDIAN_API_KEY) {
    try {
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 3);
      const fromDateStr = fromDate.toISOString().split('T')[0];

      const guardianUrl = new URL('https://content.guardianapis.com/search');
      guardianUrl.searchParams.set('api-key', GUARDIAN_API_KEY);
      guardianUrl.searchParams.set('from-date', fromDateStr);
      guardianUrl.searchParams.set('order-by', 'newest');
      guardianUrl.searchParams.set('page-size', Math.min(Math.max(Number(limit) || 20, 10), 50).toString());
      guardianUrl.searchParams.set('page', (Number(page) + 1).toString());
      guardianUrl.searchParams.set('show-fields', 'headline,trailText,thumbnail,publicationDate,sectionName');

      const sections = {
        politics: 'politics',
        science: 'science',
        health: 'society',
        culture: 'culture',
        climate: 'environment',
        sport: 'sport',
        sports: 'sport',
      };
      if (sections[tab]) guardianUrl.searchParams.set('section', sections[tab]);

      if (q || topic) {
        guardianUrl.searchParams.set('q', q || topic);
      }
      if (tab === 'world') {
        guardianUrl.searchParams.set('section', 'world');
      } else if (tab === 'tech' || tab === 'technology') {
        guardianUrl.searchParams.set('section', 'technology');
      } else if (tab === 'economy' || tab === 'business') {
        guardianUrl.searchParams.set('section', 'business');
      }

      const guardianRes = await fetch(guardianUrl.toString(), {
        signal: AbortSignal.timeout(5000),
      });
      if (!guardianRes.ok) {
        console.warn(`[news] Guardian API returned HTTP ${guardianRes.status}`);
      } else {
        const data = await guardianRes.json();
        const results = (data?.response?.results || []).filter((item) =>
          isRecentNews(item.fields?.publicationDate || item.webPublicationDate),
        );
        if (results.length > 0) {
          const articles = results.map((item, idx) => {
            const art = {
              id: `guardian-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
              headline: item.fields?.headline || item.webTitle,
              outlet: 'The Guardian',
              summary: (item.fields?.trailText || item.webTitle).replace(/<[^>]+>/g, ''),
              url: item.webUrl,
              imageUrl: item.fields?.thumbnail || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80',
              publishedAt: item.fields?.publicationDate || item.webPublicationDate || new Date().toISOString(),
              outletCount: 20 + ((idx * 7) % 30),
              sourceType: 'wire',
              tab: ['for-you', 'trending', tab || 'world'],
            };
            liveArticleCache.set(art.id, art);
            return art;
          });
          return sendCachedNews(res, cacheKey, articles);
        }
        console.warn('[news] Guardian API returned 0 recent articles');
      }
    } catch (err) {
      console.warn('[news] Guardian API fetch failed:', sanitizeErrorMessage(err));
    }
  }

  // 3. Try forwarding to AI service scout endpoint
  try {
    const scoutRes = await fetch(`${AI_SERVICE_URL}/scout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        query: q || topic || 'top news',
        country: country || undefined,
        limit: 30,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!scoutRes.ok) {
      console.warn(`[news] AI scout returned HTTP ${scoutRes.status}`);
    } else {
      const data = await scoutRes.json();
      const rawList = (Array.isArray(data) ? data : data?.articles || []).filter((item) =>
        isRecentNews(item.published_at || item.publishedAt),
      );
      if (rawList.length > 0) {
        const articles = rawList.map((item, idx) => {
          const art = {
            id: item.id || `scout-${idx}-${Date.now()}`,
            headline: item.title || item.headline || 'Untitled',
            outlet: item.outlet || 'News Wire',
            summary: item.snippet || item.summary || '',
            url: item.url || '',
            imageUrl: item.image_url || item.imageUrl || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80',
            publishedAt: item.published_at || item.publishedAt || new Date().toISOString(),
            outletCount: 20 + ((idx * 7) % 30),
            sourceType: item.source_type || 'wire',
            tab: ['for-you', 'trending', tab || 'world'],
          };
          liveArticleCache.set(art.id, art);
          return art;
        });
        return sendCachedNews(res, cacheKey, articles);
      }
      console.warn('[news] AI scout returned 0 recent articles');
    }
  } catch (err) {
    console.warn('[news] AI scout fetch failed:', sanitizeErrorMessage(err));
  }

  // Live providers failed: serve recent stale cache if available, otherwise 502 (never fixtures)
  if (staleArticles?.length) {
    res.setHeader('X-Cache', 'STALE');
    return res.json(staleArticles);
  }
  return res.status(502).json({ error: 'News providers are currently unavailable. Please retry.' });
});

// GET /api/articles/:id (or /api/news/:id)
router.get('/:id', (req, res) => {
  const cached = liveArticleCache.get(req.params.id);
  if (cached) return res.json(cached);

  if (req.isMock) {
    const article = fixtures.articles.find((a) => a.id === req.params.id);
    if (article) return res.json(normalizeArticle(article));
  }

  return res.status(404).json({ error: 'Article not found' });
});

module.exports = router;
