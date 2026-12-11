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
