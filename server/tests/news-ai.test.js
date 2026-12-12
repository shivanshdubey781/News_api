'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

test('news pagination, article AI context, and upstream failures', async t => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.isMock = false; next(); });
  app.use('/news', require('../routes/news'));
  app.use('/ai', require('../routes/ai'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; server.closeAllConnections(); server.close(); });
  let scoutCalls = 0;
  let askBody;
  let failAsk = false;
  global.fetch = async (url, options) => {
    if (String(url).startsWith(base)) return originalFetch(url, options);
    if (String(url).endsWith('/scout')) {
      scoutCalls++;
      return Response.json({ articles: Array.from({ length: 25 }, (_, i) => ({
        url: `https://example.com/${i}`, title: `Story ${i}`, outlet: 'Indian outlet',
        snippet: `Facts for story ${i}`, published_at: '2026-11-05T00:00:00Z',
      })), provider_status: { gnews: 'ok', newsdata: 'ok' } });
    }
    askBody = JSON.parse(options.body);
    return failAsk ? new Response('', { status: 503 }) : new Response('data: {"token":"Summary"}\n\ndata: {"done":true}\n\n');
  };

  await t.test('India pages differ and reuse one provider request', async () => {
    const first = await (await originalFetch(`${base}/news?tab=india&page=0&limit=10`)).json();
    const second = await (await originalFetch(`${base}/news?tab=india&page=1&limit=10`)).json();
    assert.equal(first.length, 10);
    assert.equal(second.length, 10);
    assert.equal(new Set([...first, ...second].map(a => a.id)).size, 20);
    assert.equal(scoutCalls, 1);
  });
  await t.test('article quick actions forward the selected story and finish the stream', async () => {
    const response = await originalFetch(`${base}/ai/ask`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Summarize this article', article: {
        headline: 'Selected story', summary: 'Selected facts', url: 'https://example.com/selected', outlet: 'Outlet',
      } }) });
    assert.match(await response.text(), /Summary/);
    assert.equal(askBody.source_articles[0].snippet, 'Selected facts');
    assert.equal(scoutCalls, 1);
  });
  await t.test('previous briefing stories are excluded', async () => {
    const response = await originalFetch(`${base}/ai/ask`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Summarize top stories', previousArticleUrls: ['https://example.com/0'] }) });
    await response.text();
    assert.equal(askBody.source_articles.length, 10);
    assert.ok(!askBody.source_articles.some(a => a.url === 'https://example.com/0'));
  });
  await t.test('AI outage returns an error instead of repeated fixture news', async () => {
    failAsk = true;
    const response = await originalFetch(`${base}/ai/ask`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Summarize', article: { headline: 'Story', url: 'https://example.com/selected', outlet: 'Outlet' } }) });
    assert.equal(response.status, 502);
  });
  await t.test('live news outage returns 502 instead of empty array or sample fixtures', async () => {
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return new Response('', { status: 503 });
    };
    const response = await originalFetch(`${base}/news?tab=world&page=0&limit=10`);
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.ok(body.error);
    // Repeat request should still hit upstream and return 502 (not cached)
    const second = await originalFetch(`${base}/news?tab=world&page=0&limit=10`);
    assert.equal(second.status, 502);
  });
});

test('mock mode normalizes fixtures and live Guardian logs omit API key', async t => {
  const originalKey = process.env.GUARDIAN_API_KEY;
  process.env.GUARDIAN_API_KEY = 'dummy-guardian-secret-12345';
  const newsRoutePath = require.resolve('../routes/news');
  delete require.cache[newsRoutePath];

  let mockFlag = true;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.isMock = mockFlag; next(); });
  app.use('/news', require('../routes/news'));

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const originalFetch = global.fetch;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));

  t.after(() => {
    global.fetch = originalFetch;
    console.warn = originalWarn;
    if (originalKey === undefined) delete process.env.GUARDIAN_API_KEY;
    else process.env.GUARDIAN_API_KEY = originalKey;
    delete require.cache[newsRoutePath];
    server.closeAllConnections();
    server.close();
  });

  await t.test('req.isMock returns fixtures normalized with headline and summary', async () => {
    mockFlag = true;
    const response = await originalFetch(`${base}/news`);
    assert.equal(response.status, 200);
    const articles = await response.json();
    assert.ok(Array.isArray(articles) && articles.length > 0);
    assert.ok(articles[0].headline);
    assert.equal(typeof articles[0].summary, 'string');
  });

  await t.test('Guardian and scout errors log reason without leaking API key', async () => {
    mockFlag = false;
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      if (String(url).includes('guardianapis.com')) {
        throw new Error(`request to ${url} failed: ECONNREFUSED`);
      }
      return new Response('', { status: 503 });
    };
    const response = await originalFetch(`${base}/news?tab=tech`);
    assert.equal(response.status, 502);
    const joined = warnings.join('\n');
    assert.match(joined, /Guardian API fetch failed/);
    assert.match(joined, /AI scout returned HTTP 503/);
    assert.ok(!joined.includes('dummy-guardian-secret-12345'));
  });
});

test('POST /ai/image uses Gemini generateContent, x-goog-api-key header, and distinct error messages', async t => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_IMAGE_MODEL;
  process.env.GEMINI_API_KEY = 'dummy-gemini-secret-98765';
  delete process.env.GEMINI_IMAGE_MODEL;

  const app = express();
  app.use(express.json());
  app.use('/ai', require('../routes/ai'));

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const originalFetch = global.fetch;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));

  t.after(() => {
    global.fetch = originalFetch;
    console.warn = originalWarn;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_IMAGE_MODEL;
    else process.env.GEMINI_IMAGE_MODEL = originalModel;
    server.closeAllConnections();
    server.close();
  });

  await t.test('uses default recommended model, x-goog-api-key header, and returns { imageBase64, mimeType }', async () => {
    let seenUrl;
    let seenHeaders;
    let seenBody;
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      seenUrl = String(url);
      seenHeaders = options?.headers || {};
      seenBody = JSON.parse(options?.body || '{}');
      return Response.json({
        candidates: [{
          content: {
            parts: [
              { text: 'Generated image' },
              { inlineData: { mimeType: 'image/jpeg', data: 'QUJDREVGRw==' } },
            ],
          },
        }],
      });
    };

    const res = await originalFetch(`${base}/ai/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Newsroom studio at dawn' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { imageBase64: 'QUJDREVGRw==', mimeType: 'image/jpeg' });
    assert.equal(
      seenUrl,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent',
    );
    assert.ok(!seenUrl.includes('dummy-gemini-secret-98765'));
    assert.equal(seenHeaders['x-goog-api-key'], 'dummy-gemini-secret-98765');
    assert.deepEqual(seenBody.generationConfig?.responseModalities, ['TEXT', 'IMAGE']);
    assert.equal(seenBody.contents?.[0]?.parts?.[0]?.text, 'Newsroom studio at dawn');
  });

  await t.test('respects GEMINI_IMAGE_MODEL override when set', async () => {
    process.env.GEMINI_IMAGE_MODEL = 'gemini-nano-banana-2.1';
    let seenUrl;
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      seenUrl = String(url);
      return Response.json({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'aW1n' } }] } }],
      });
    };

    const res = await originalFetch(`${base}/ai/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'City skyline' }),
    });
    assert.equal(res.status, 200);
    assert.equal(
      seenUrl,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent',
    );
    delete process.env.GEMINI_IMAGE_MODEL;
  });

  await t.test('returns distinct readable errors for bad key, missing billing, and retired model without leaking key', async () => {
    warnings.length = 0;

    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return new Response(JSON.stringify({
        error: {
          code: 400,
          status: 'INVALID_ARGUMENT',
          message: 'API key not valid for dummy-gemini-secret-98765. Please pass a valid API key.',
          details: [{ reason: 'API_KEY_INVALID' }],
        },
      }), { status: 400 });
    };
    const badKeyRes = await originalFetch(`${base}/ai/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });
    assert.equal(badKeyRes.status, 502);
    const badKeyBody = await badKeyRes.json();

    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return new Response(JSON.stringify({
        error: {
          code: 400,
          status: 'FAILED_PRECONDITION',
          message: 'Gemini API free tier is not available; enable billing.',
        },
      }), { status: 400 });
    };
    const billingRes = await originalFetch(`${base}/ai/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });
    assert.equal(billingRes.status, 502);
    const billingBody = await billingRes.json();

    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return new Response(JSON.stringify({
        error: {
          code: 404,
          status: 'NOT_FOUND',
          message: 'models/imagen-3.0-generate-001 is not found for API version v1beta.',
        },
      }), { status: 404 });
    };
    const retiredRes = await originalFetch(`${base}/ai/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });
    assert.equal(retiredRes.status, 502);
    const retiredBody = await retiredRes.json();

    assert.match(badKeyBody.detail, /GEMINI_API_KEY/i);
    assert.match(billingBody.detail, /billing/i);
    assert.match(retiredBody.detail, /GEMINI_IMAGE_MODEL|unavailable|retired/i);
    assert.equal(new Set([badKeyBody.detail, billingBody.detail, retiredBody.detail]).size, 3);

    const logOutput = warnings.join('\n');
    assert.match(logOutput, /\(400\)/);
    assert.match(logOutput, /\(404\)/);
    assert.match(logOutput, /enable billing/i);
    assert.ok(!logOutput.includes('dummy-gemini-secret-98765'));
  });
});

test('POST /ai/speech-to-english validates upload, calls Groq endpoints, handles errors and stricter rate limit', async t => {
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'dummy-groq-secret-54321';

  const app = express();
  app.use(express.json());
  app.use('/ai', require('../routes/ai'));

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const originalFetch = global.fetch;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));

  t.after(() => {
    global.fetch = originalFetch;
    console.warn = originalWarn;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    server.closeAllConnections();
    server.close();
  });

  await t.test('rejects non-audio uploads and files exceeding 10 MB', async () => {
    const textForm = new FormData();
    textForm.append('audio', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');
    const badTypeRes = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: textForm,
    });
    assert.equal(badTypeRes.status, 400);
    const badTypeBody = await badTypeRes.json();
    assert.match(badTypeBody.detail, /audio/i);

    const bigForm = new FormData();
    const bigBuffer = Buffer.alloc(10 * 1024 * 1024 + 1024, 1);
    bigForm.append('audio', new Blob([bigBuffer], { type: 'audio/m4a' }), 'huge.m4a');
    const tooBigRes = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: bigForm,
    });
    assert.equal(tooBigRes.status, 413);
    const tooBigBody = await tooBigRes.json();
    assert.match(tooBigBody.detail, /10 MB/i);
  });

  await t.test('returns 503 when GROQ_API_KEY is missing', async () => {
    delete process.env.GROQ_API_KEY;
    const form = new FormData();
    form.append('audio', new Blob([Buffer.from('fake-audio')], { type: 'audio/m4a' }), 'clip.m4a');
    const res = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.match(body.detail, /GROQ_API_KEY/i);
    process.env.GROQ_API_KEY = 'dummy-groq-secret-54321';
  });

  await t.test('calls Groq transcriptions + translations with whisper-large-v3 and returns original + English', async () => {
    const calls = [];
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      const urlStr = String(url);
      calls.push({
        url: urlStr,
        auth: options?.headers?.Authorization,
        model: options?.body?.get?.('model'),
        responseFormat: options?.body?.get?.('response_format'),
      });
      if (urlStr.endsWith('/audio/transcriptions')) {
        return Response.json({ text: 'नमस्ते दुनिया', language: 'hindi' });
      }
      return Response.json({ text: 'Hello world' });
    };

    const form = new FormData();
    form.append('audio', new Blob([Buffer.from('fake-m4a')], { type: 'audio/m4a' }), 'voice.m4a');
    const res = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, {
      originalText: 'नमस्ते दुनिया',
      detectedLanguage: 'hindi',
      englishText: 'Hello world',
    });
    assert.equal(calls.length, 2);
    assert.ok(calls.some(c => c.url === 'https://api.groq.com/openai/v1/audio/transcriptions'));
    assert.ok(calls.some(c => c.url === 'https://api.groq.com/openai/v1/audio/translations'));
    for (const c of calls) {
      assert.equal(c.auth, 'Bearer dummy-groq-secret-54321');
      assert.equal(c.model, 'whisper-large-v3');
      assert.equal(c.responseFormat, 'verbose_json');
    }
  });

  await t.test('returns clear errors for empty speech and Groq quota limits without logging key', async () => {
    warnings.length = 0;

    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return Response.json({ text: '   ', language: 'english' });
    };
    const emptyForm = new FormData();
    emptyForm.append('audio', new Blob([Buffer.from('silence')], { type: 'audio/m4a' }), 'silence.m4a');
    const emptyRes = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: emptyForm,
    });
    assert.equal(emptyRes.status, 422);
    const emptyBody = await emptyRes.json();
    assert.match(emptyBody.detail, /no speech/i);

    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      return new Response(JSON.stringify({
        error: { message: 'Rate limit reached for dummy-groq-secret-54321', type: 'requests', code: 'rate_limit_exceeded' },
      }), { status: 429 });
    };
    const quotaForm = new FormData();
    quotaForm.append('audio', new Blob([Buffer.from('audio')], { type: 'audio/m4a' }), 'voice.m4a');
    const quotaRes = await originalFetch(`${base}/ai/speech-to-english`, {
      method: 'POST',
      body: quotaForm,
    });
    assert.equal(quotaRes.status, 429);
    const quotaBody = await quotaRes.json();
    assert.match(quotaBody.detail, /quota|rate limit/i);

    const logOutput = warnings.join('\n');
    assert.match(logOutput, /Groq (transcriptions|translations) error \(429\)/);
    assert.ok(!logOutput.includes('dummy-groq-secret-54321'));
  });

  await t.test('enforces stricter speech rate limit (429 after 10 requests)', async () => {
    global.fetch = async (url, options) => {
      if (String(url).startsWith(base)) return originalFetch(url, options);
      if (String(url).endsWith('/audio/transcriptions')) {
        return Response.json({ text: 'Hola', language: 'spanish' });
      }
      return Response.json({ text: 'Hello' });
    };

    // Previous 6 requests already hit the router; send additional requests until 429 triggers.
    let hitRateLimit = false;
    for (let i = 0; i < 6; i++) {
      const form = new FormData();
      form.append('audio', new Blob([Buffer.from('a')], { type: 'audio/m4a' }), 'a.m4a');
      const r = await originalFetch(`${base}/ai/speech-to-english`, {
        method: 'POST',
        body: form,
      });
      if (r.status === 429) {
        const body = await r.json();
        assert.match(body.detail, /too many speech requests/i);
        hitRateLimit = true;
        break;
      }
      assert.equal(r.status, 200);
    }
    assert.ok(hitRateLimit, 'Expected speechRateLimiter to return 429 before 12 requests');
  });
});
