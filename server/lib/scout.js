'use strict';

const crypto = require('crypto');
const cache = new Map();
const pending = new Map();
const TTL = 5 * 60 * 1000;

async function scoutNews(query, india = false, timeoutMs = 5000) {
  const key = JSON.stringify([query, india]);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.data;
  if (pending.has(key)) return pending.get(key);
  const request = (async () => {
    const response = await fetch(`${process.env.AI_SERVICE_URL || 'http://127.0.0.1:8011'}/scout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': process.env.INTERNAL_SERVICE_TOKEN || '',
      },
      body: JSON.stringify({ query, country: india ? 'in' : undefined, language: 'en',
        sources: india ? ['gnews', 'newsdata', 'rss', 'guardian'] : ['guardian', 'gdelt'],
        limit: 50, detailed: true }),
      // Keep the public news endpoint responsive if one or more providers stall.
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`News service returned ${response.status}`);
    const result = await response.json();
    const data = { articles: Array.isArray(result) ? result : result.articles || [],
      providerStatus: result.provider_status || {} };
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, { expires: Date.now() + TTL, data });
    return data;
  })();
  pending.set(key, request);
  try { return await request; } finally { pending.delete(key); }
}

function normalizeArticle(item) {
  return {
    id: item.id || `news-${crypto.createHash('sha256').update(item.url).digest('hex').slice(0, 20)}`,
    headline: item.title || item.headline || 'Untitled',
    summary: item.snippet || item.summary || '',
    outlet: item.outlet || 'Unknown', url: item.url,
    imageUrl: item.image_url || item.imageUrl,
    publishedAt: item.published_at || item.publishedAt,
    sourceType: item.source_type || item.sourceType || 'unknown', outletCount: 1,
  };
}

module.exports = { scoutNews, normalizeArticle };
