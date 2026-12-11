'use strict';

const express = require('express');
const router = express.Router();
const fixtures = require('../mock/fixtures');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8011';
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || '';
const GUARDIAN_KEY = process.env.GUARDIAN_API_KEY || '';

function normalizeCase(c) {
  const articleIds = Array.isArray(c.articleIds)
    ? c.articleIds
    : Array.isArray(c.pinnedArticles)
    ? c.pinnedArticles.map((a) => (typeof a === 'string' ? a : a.id || a.url))
    : [];

  const sources = Array.isArray(c.sources)
    ? c.sources
    : Array.isArray(c.sourceLog)
    ? c.sourceLog.map((s, idx) => ({
        id: s.id || `src-${idx}`,
        outlet: s.outlet || 'Unknown',
        url: s.url || '',
        addedAt: s.accessDate || s.addedAt || new Date().toISOString(),
        headline: s.whatItSupports || s.headline || '',
      }))
    : [];

  return {
    id: c.id,
    title: c.title || 'Untitled Case',
    description: c.description || c.topic || '',
    topic: c.topic || c.description || 'General Investigation',
    articleIds,
    claims: Array.isArray(c.claims) ? c.claims : [],
    sources,
    timeline: Array.isArray(c.timeline) ? c.timeline : [],
    createdAt: c.createdAt || new Date().toISOString(),
    updatedAt: c.updatedAt || c.createdAt || new Date().toISOString(),
    ownerId: c.ownerId || 'user-1',
  };
}

// In-memory case store initialized with normalized fixtures
const casesStore = [...fixtures.cases].map(normalizeCase);

// GET /api/cases
router.get('/', (_req, res) => {
  res.json(casesStore);
});

// GET /api/cases/ai-history/all
router.get('/ai-history/all', async (_req, res) => {
  try {
    const upstream = await fetch(`${AI_SERVICE_URL}/history/all`, {
      headers: { 'X-Internal-Token': INTERNAL_SERVICE_TOKEN },
    });
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch (_e) {}
  res.json([]);
});

// GET /api/cases/:id
router.get('/:id', (req, res) => {
  const c = casesStore.find((item) => item.id === req.params.id);
  if (!c) {
    return res.status(404).json({ error: 'Case not found' });
  }
  res.json(c);
});

// GET /api/cases/:id/ai-history
router.get('/:id/ai-history', async (req, res) => {
  try {
    const upstream = await fetch(`${AI_SERVICE_URL}/history/${req.params.id}`, {
      headers: { 'X-Internal-Token': INTERNAL_SERVICE_TOKEN },
    });
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch (_e) {}
  res.json([]);
});

// POST /api/cases
router.post('/', (req, res) => {
  const { title, description, topic } = req.body || {};
  if (!title) {
    return res.status(400).json({ error: 'Title is required' });
  }

  const now = new Date().toISOString();
  const newCase = {
    id: `case-${Date.now()}`,
    title: title.trim(),
    description: (description || topic || '').trim(),
    topic: (topic || description || 'General Investigation').trim(),
    createdAt: now,
    updatedAt: now,
    ownerId: req.user?.id || 'user-1',
    articleIds: [],
    claims: [],
    sources: [],
    timeline: [],
  };

  casesStore.unshift(newCase);
  res.status(201).json(newCase);
});

// POST /api/cases/:id/articles (AI/user pins an article to a case)
router.post('/:id/articles', (req, res) => {
  const c = casesStore.find((item) => item.id === req.params.id);
  if (!c) {
    return res.status(404).json({ error: 'Case not found' });
  }

  const { articleId, article } = req.body || {};
  const idToAdd = articleId || article?.id;
  if (!idToAdd) {
    return res.status(400).json({ error: 'articleId or article is required' });
  }

  if (!c.articleIds.includes(idToAdd)) {
    c.articleIds.push(idToAdd);
    if (article) {
      c.sources.push({
        id: `src-${Date.now()}`,
        outlet: article.outlet || 'Unknown',
        url: article.url || '',
        addedAt: new Date().toISOString(),
        headline: article.headline || article.title || '',
      });
    }
    c.updatedAt = new Date().toISOString();
  }

  res.json({ ok: true, case: c });
});

// POST /api/cases/:id/scout (AI scouts recommended articles for this case)
router.post('/:id/scout', async (req, res) => {
  const c = casesStore.find((item) => item.id === req.params.id);
  const query = req.body?.query || c?.title || 'World News';

  // 1. First attempt via Guardian API for live news
  try {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - 14);
    const fromDateStr = fromDate.toISOString().split('T')[0];

    const url = new URL('https://content.guardianapis.com/search');
    url.searchParams.set('api-key', GUARDIAN_KEY);
    url.searchParams.set('q', query);
    url.searchParams.set('from-date', fromDateStr);
    url.searchParams.set('order-by', 'relevance');
    url.searchParams.set('page-size', '10');
    url.searchParams.set('show-fields', 'headline,trailText,thumbnail,publicationDate');

    const guardianRes = await fetch(url.toString());
    if (guardianRes.ok) {
      const gdata = await guardianRes.json();
      const results = gdata?.response?.results ?? [];
      if (results.length > 0) {
        const articles = results.map((item, idx) => ({
          id: `guardian-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          headline: item.fields?.headline || item.webTitle,
          outlet: 'The Guardian',
          summary: (item.fields?.trailText || item.webTitle).replace(/<[^>]+>/g, ''),
          url: item.webUrl,
          imageUrl: item.fields?.thumbnail || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80',
          publishedAt: item.fields?.publicationDate || item.webPublicationDate || new Date().toISOString(),
          outletCount: 20 + idx * 3,
          sourceType: 'wire',
        }));
        return res.json(articles);
      }
    }
  } catch (_e) {}

  // 2. Fallback to AI service /scout (queries GNews, NewsData, RSS feeds)
  try {
    const upstream = await fetch(`${AI_SERVICE_URL}/scout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({ query, limit: 10 }),
    });
    if (upstream.ok) {
      const data = await upstream.json();
      const rawList = Array.isArray(data) ? data : data?.articles || [];
      if (rawList.length > 0) {
        const articles = rawList.map((item, idx) => ({
          id: item.id || `scout-${idx}-${Date.now()}`,
          headline: item.title || item.headline || 'Untitled',
          outlet: item.outlet || 'News Wire',
          summary: item.snippet || item.summary || '',
          url: item.url || '',
          imageUrl: item.image_url || item.imageUrl || 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80',
          publishedAt: item.published_at || item.publishedAt || new Date().toISOString(),
          outletCount: 20 + idx * 3,
          sourceType: item.source_type || 'wire',
        }));
        return res.json(articles);
      }
    }
  } catch (_e) {}

  res.json([]);
});

// POST /api/cases/:id/sources
router.post('/:id/sources', (req, res) => {
  const c = casesStore.find((item) => item.id === req.params.id);
  if (!c) {
    return res.status(404).json({ error: 'Case not found' });
  }

  const { url, outlet, accessDate, whatItSupports } = req.body || {};
  if (!url || !outlet) {
    return res.status(400).json({ error: 'url and outlet are required' });
  }

  const entry = {
    id: `src-${Date.now()}`,
    url,
    outlet,
    addedAt: accessDate || new Date().toISOString(),
    headline: whatItSupports || 'General supporting reference',
  };

  c.sources.push(entry);
  c.updatedAt = new Date().toISOString();
  res.status(201).json({ ok: true, entry });
});

// GET /api/cases/:id/sources.csv
router.get('/:id/sources.csv', (req, res) => {
  const c = casesStore.find((item) => item.id === req.params.id);
  if (!c) {
    return res.status(404).send('Case not found');
  }

  const headers = ['URL', 'Outlet', 'Access Date', 'What It Supports'];
  const rows = c.sources.map((entry) => [
    `"${(entry.url || '').replace(/"/g, '""')}"`,
    `"${(entry.outlet || '').replace(/"/g, '""')}"`,
    `"${(entry.addedAt || '').replace(/"/g, '""')}"`,
    `"${(entry.headline || '').replace(/"/g, '""')}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="source-log-${req.params.id}.csv"`
  );
  res.send(csv);
});

module.exports = router;


