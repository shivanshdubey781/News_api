'use strict';

const express = require('express');
const router = express.Router();
const fixtures = require('../mock/fixtures');
const { scoutNews } = require('../lib/scout');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8011';
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || '';

// Helper to stream mock response via SSE
function sendMockSse(res, body) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const action = body.action || 'chat';
  const tokens = fixtures.streamedAnswer.split(' ');
  let idx = 0;

  const interval = setInterval(() => {
    if (idx < tokens.length) {
      const data = JSON.stringify({ token: tokens[idx] + ' ' });
      res.write(`data: ${data}\n\n`);
      idx++;
    } else {
      clearInterval(interval);
      const doneData = JSON.stringify({
        done: true,
        id: `ai-${Date.now()}`,
        citations: fixtures.citations,
        comparison: action === 'compare' ? fixtures.comparison : undefined,
        timeline: action === 'timeline' ? fixtures.timeline : undefined,
        verifyResult: action === 'verify' ? fixtures.verifyResult : undefined,
      });
      res.write(`data: ${doneData}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  }, 20);

  reqCloseHandler(res, interval);
}

function reqCloseHandler(res, interval) {
  res.on('close', () => {
    clearInterval(interval);
    res.end();
  });
}

// POST /api/ai/ask
router.post('/ask', async (req, res) => {
  const body = req.body || {};

  if (req.isMock) {
    return sendMockSse(res, body);
  }

  // Forward to FastAPI SSE stream
  try {
    const investigationId = body.caseId || 'global';
    const question = body.message || body.prompt || 'Summarize this news story.';
    const selected = body.article;
    let sourceArticles = selected?.url ? [{ url: selected.url, title: selected.headline,
      outlet: selected.outlet, snippet: selected.summary, published_at: selected.publishedAt }] : [];
    const related = /compare|timeline|sources|outlets/i.test(question);
    const isSimpleGreeting = /^(hi+|hello+|hey+|good\s*(morning|afternoon|evening)|how\s*are\s*you)[!.\s]*$/i.test(question.trim());
    // Don't stall simple greetings while the news scout queries providers.
    const needsNewsContext = !isSimpleGreeting && (!selected || related);
    if (needsNewsContext) {
      const india = /india|regional|state news|odisha/i.test(question);
      const isHeadlinesRequest = /latest|headlines?|top stories|trending|what'?s happening|current news|today'?s news/i.test(question);
      const indiaStoryPattern = /\b(india|indian|new delhi|delhi|mumbai|maharashtra|bengaluru|bangalore|karnataka|chennai|tamil nadu|kerala|kolkata|west bengal|hyderabad|telangana|odisha|bhubaneswar|uttar pradesh|uttarakhand|rajasthan|gujarat|bihar|jharkhand|punjab|haryana|assam|goa|madhya pradesh|chhattisgarh|himachal pradesh|jammu|kashmir|ladakh|sikkim|manipur|mizoram|nagaland|tripura|arunachal pradesh|andhra pradesh|puducherry|lok sabha|rajya sabha|rbi)\b/i;
      const query = selected ? selected.headline :
        (/summarize|takeaways|top stories|timeline|compare/i.test(question) || isHeadlinesRequest
          ? (india ? '' : 'world') : question);
      try {
        // Keep the assistant responsive if live news providers are slow. The
        // model can still answer without citations when the scout times out.
        const batch = await scoutNews(query, india, 5000);
        const previous = new Set(body.previousArticleUrls || []);
        const seenUrls = new Set(sourceArticles.map(a => a.url));
        const seenTitles = new Set(sourceArticles.map(a => a.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')));
        for (const a of batch.articles) {
          const editorialMarkers = `${a.url || ''} ${a.title || ''} ${a.snippet || ''} ${a.outlet || ''}`;
          if (/advertorial|sponsored|paid\s+content|brand\s+studio|partner\s+content/i.test(editorialMarkers)) continue;
          if (india && isHeadlinesRequest && (/\/(?:opinion|editorial)(?:\/|$)/i.test(a.url || '')
            || /\bopinion\b/i.test(a.outlet || '')
            || /india[-\s]?born|indian[-\s]american|indian[-\s]origin|diaspora|\busa?\b|united states|los angeles|bergen county/i.test(`${a.title || ''} ${a.snippet || ''}`)
            || /\/(?:world|world-news|us-news|america|international)\//i.test(a.url || ''))) continue;
          // India roundups should not be padded with unrelated global-market,
          // sports, or lifestyle stories just because an aggregator returned them.
          if (india && isHeadlinesRequest && !indiaStoryPattern.test(`${a.title || ''} ${a.snippet || ''}`)) continue;
          const title = a.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
          if (seenUrls.has(a.url) || seenTitles.has(title) || (!selected && previous.has(a.url))) continue;
          seenUrls.add(a.url); seenTitles.add(title); sourceArticles.push(a);
          if (sourceArticles.length >= 10) break;
        }
      } catch (_err) { /* The assistant can explain missing source coverage. */ }
    }


    const upstream = await fetch(`${AI_SERVICE_URL}/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        investigation_id: investigationId,
        question: question,
        stream: true,
        source_articles: sourceArticles,
      }),
    });

    if (!upstream.ok || !upstream.body) {
      console.warn(`[ai proxy] /ask upstream returned ${upstream.status}`);
      return res.status(502).json({ error: 'AI service unavailable. Please retry.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const reader = upstream.body.getReader();
    res.on('close', () => reader.cancel().catch(() => {}));

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  } catch (err) {
    console.warn('[ai proxy] Upstream failed:', err.message);
    if (res.headersSent) return res.end();
    return res.status(502).json({ error: 'AI service unavailable. Please retry.' });
  }
});

// POST /api/ai/compare
router.post('/compare', async (req, res) => {
  const { investigation_id, event_query } = req.body || {};

  if (req.isMock) {
    return res.json(fixtures.comparison);
  }

  try {
    const resp = await fetch(`${AI_SERVICE_URL}/compare`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        investigation_id: investigation_id || 'global',
        event_query: event_query || 'Compare outlets on this event',
      }),
    });

    if (!resp.ok) {
      return res.json(fixtures.comparison);
    }
    const data = await resp.json();
    res.json(data);
  } catch (_e) {
    res.json(fixtures.comparison);
  }
});

// POST /api/ai/timeline
router.post('/timeline', async (req, res) => {
  const { investigation_id, story_query } = req.body || {};

  if (req.isMock) {
    return res.json(fixtures.timeline);
  }

  try {
    const resp = await fetch(`${AI_SERVICE_URL}/timeline`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        investigation_id: investigation_id || 'global',
        story_query: story_query || 'Build timeline for this story',
      }),
    });

    if (!resp.ok) {
      return res.json(fixtures.timeline);
    }
    const data = await resp.json();
    res.json(data);
  } catch (_e) {
    res.json(fixtures.timeline);
  }
});

// POST /api/ai/verify
router.post('/verify', async (req, res) => {
  const { claim, investigation_id } = req.body || {};

  if (req.isMock) {
    return res.json(fixtures.verifyResult);
  }

  try {
    const resp = await fetch(`${AI_SERVICE_URL}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        claim: claim || 'Verify this claim',
        investigation_id: investigation_id || undefined,
      }),
    });

    if (!resp.ok) {
      return res.json(fixtures.verifyResult);
    }
    const data = await resp.json();
    res.json(data);
  } catch (_e) {
    res.json(fixtures.verifyResult);
  }
});

// POST /api/ai/image — Generate an image from a text prompt using Gemini
router.post('/image', async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ detail: 'prompt is required' });

  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return res.status(503).json({ detail: 'Image generation not configured (missing GEMINI_API_KEY)' });
  }

  try {
    // Use Gemini imagen endpoint
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-001:predict?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio: '1:1' },
        }),
      },
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.warn('[image] Gemini API error:', geminiRes.status, errText);
      return res.status(502).json({ detail: `Image generation failed: ${geminiRes.status}` });
    }

    const data = await geminiRes.json();
    const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
    if (!b64) return res.status(502).json({ detail: 'No image in Gemini response' });

    return res.json({ imageBase64: b64 });
  } catch (err) {
    console.error('[image] Error:', err.message);
    return res.status(500).json({ detail: 'Internal error generating image' });
  }
});

module.exports = router;

