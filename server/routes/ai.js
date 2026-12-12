'use strict';

const express = require('express');
const router = express.Router();
const multer = require('multer');
const fixtures = require('../mock/fixtures');
const { scoutNews } = require('../lib/scout');
const { speechRateLimiter } = require('../middleware/rateLimit');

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

const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-nano-banana-3';

function formatGeminiImageError(status, rawBody, model, apiKey) {
  let googleErr = {};
  try {
    const parsed = JSON.parse(rawBody);
    googleErr = parsed?.error || parsed || {};
  } catch (_e) {
    // Non-JSON upstream error body
  }

  const rawMessage = String(googleErr.message || rawBody || `HTTP ${status}`).trim();
  const safeMessage = apiKey ? rawMessage.split(apiKey).join('[REDACTED]') : rawMessage;
  const googleStatus = String(googleErr.status || googleErr.code || '').toUpperCase();
  const reasons = Array.isArray(googleErr.details)
    ? googleErr.details.map((d) => d?.reason).filter(Boolean).join(',')
    : '';
  const combined = `${googleStatus} ${reasons} ${safeMessage}`;

  if (
    status === 401
    || /API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|authentication/i.test(combined)
    || /api key not valid|invalid api key|expired.*api key|api key.*missing/i.test(safeMessage)
  ) {
    return {
      safeMessage,
      detail: 'Invalid or expired GEMINI_API_KEY. Verify the API key configured on the server.',
    };
  }

  if (
    status === 402
    || googleStatus === 'FAILED_PRECONDITION'
    || /payment_required|billing|free tier.*not available|paid tier|enable billing|prepay|limit:\s*0\b/i.test(combined)
  ) {
    return {
      safeMessage,
      detail: 'Gemini image generation requires an active billing plan on your Google AI project.',
    };
  }

  if (
    status === 404
    || googleStatus === 'NOT_FOUND'
    || /not found for API version|is not found|not supported for generateContent|retired|deprecated|shut down/i.test(combined)
  ) {
    return {
      safeMessage,
      detail: `Image model "${model}" is unavailable or retired. Update GEMINI_IMAGE_MODEL.`,
    };
  }

  if (status === 429 || googleStatus === 'RESOURCE_EXHAUSTED') {
    return {
      safeMessage,
      detail: 'Gemini image generation rate limit or quota exceeded. Please try again shortly.',
    };
  }

  if (status === 403 || googleStatus === 'PERMISSION_DENIED') {
    return {
      safeMessage,
      detail: `Gemini API permission denied: ${safeMessage}`,
    };
  }

  return {
    safeMessage,
    detail: `Image generation failed (${status}): ${safeMessage}`,
  };
}

// POST /api/ai/image — Generate an image from a text prompt using Gemini Nano Banana
router.post('/image', async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ detail: 'prompt is required' });

  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return res.status(503).json({ detail: 'Image generation not configured (missing GEMINI_API_KEY)' });
  }

  const model = (process.env.GEMINI_IMAGE_MODEL || '').trim() || DEFAULT_GEMINI_IMAGE_MODEL;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: {
              aspectRatio: '1:1',
            },
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      const { safeMessage, detail } = formatGeminiImageError(
        geminiRes.status,
        errText,
        model,
        GEMINI_API_KEY,
      );
      console.warn(`[image] Gemini API error (${geminiRes.status}): ${safeMessage}`);
      return res.status(502).json({ detail });
    }

    const data = await geminiRes.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((part) => part?.inlineData?.data);
    const imageBase64 = imagePart?.inlineData?.data;
    if (!imageBase64) {
      const blockReason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
      const reasonSuffix = blockReason ? ` (${blockReason})` : '';
      return res.status(502).json({ detail: `No image in Gemini response${reasonSuffix}` });
    }

    const mimeType = imagePart.inlineData.mimeType || 'image/png';
    return res.json({ imageBase64, mimeType });
  } catch (err) {
    const safeErr = GEMINI_API_KEY
      ? String(err?.message || err).split(GEMINI_API_KEY).join('[REDACTED]')
      : String(err?.message || err);
    console.error('[image] Error:', safeErr);
    return res.status(500).json({ detail: 'Internal error generating image' });
  }
});

const GROQ_WHISPER_MODEL = 'whisper-large-v3';
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MIME_EXT_MAP = {
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mp4': 'm4a',
  'audio/aac': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
};

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
  fileFilter(_req, file, cb) {
    if (file?.mimetype && /^audio\//i.test(file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Only audio files are supported.');
    err.code = 'INVALID_AUDIO_TYPE';
    return cb(err);
  },
}).fields([
  { name: 'audio', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);

function handleAudioUpload(req, res, next) {
  audioUpload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ detail: 'Audio recording is too large (maximum 10 MB).' });
    }
    if (err.code === 'INVALID_AUDIO_TYPE' || err instanceof multer.MulterError) {
      return res.status(400).json({ detail: err.message || 'Invalid audio upload.' });
    }
    return next(err);
  });
}

function buildGroqAudioForm(file) {
  const mime = String(file.mimetype || 'audio/m4a').split(';')[0].trim().toLowerCase();
  const ext = MIME_EXT_MAP[mime] || 'm4a';
  const baseName = (file.originalname || `recording.${ext}`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const filename = /\.[a-z0-9]+$/i.test(baseName) ? baseName : `${baseName}.${ext}`;

  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: mime }), filename);
  form.append('model', GROQ_WHISPER_MODEL);
  form.append('response_format', 'verbose_json');
  return form;
}

function formatGroqSpeechError(status, rawBody, apiKey) {
  let errObj = {};
  try {
    const parsed = JSON.parse(rawBody);
    errObj = parsed?.error || parsed || {};
  } catch (_e) {
    // Non-JSON upstream error body
  }
  const rawMessage = String(errObj.message || rawBody || `HTTP ${status}`).trim();
  const safeMessage = apiKey ? rawMessage.split(apiKey).join('[REDACTED]') : rawMessage;
  const errCode = String(errObj.code || errObj.type || '').toLowerCase();

  if (status === 401 || /invalid_api_key|authentication/i.test(`${errCode} ${safeMessage}`)) {
    return {
      httpStatus: 502,
      safeMessage,
      detail: 'Speech service authentication failed. Check GROQ_API_KEY on the server.',
    };
  }
  if (
    status === 429
    || /rate_limit|insufficient_quota|quota|too many requests/i.test(`${errCode} ${safeMessage}`)
  ) {
    return {
      httpStatus: 429,
      safeMessage,
      detail: 'Groq speech quota or rate limit reached. Please wait a moment and try again.',
    };
  }
  if (status === 413) {
    return {
      httpStatus: 413,
      safeMessage,
      detail: 'Audio recording exceeds the maximum size allowed by the speech service.',
    };
  }
  return {
    httpStatus: 502,
    safeMessage,
    detail: `Speech translation failed (${status}): ${safeMessage}`,
  };
}

// POST /api/ai/speech-to-english — Transcribe original speech + detected language, and translate to English via Groq
router.post('/speech-to-english', speechRateLimiter, handleAudioUpload, async (req, res) => {
  const uploadedFile = req.file || req.files?.audio?.[0] || req.files?.file?.[0];
  if (!uploadedFile) {
    return res.status(400).json({ detail: 'Audio file is required.' });
  }
  if (!uploadedFile.buffer || uploadedFile.buffer.length === 0) {
    return res.status(400).json({ detail: 'Recorded audio file is empty.' });
  }

  const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
  if (!GROQ_API_KEY) {
    return res.status(503).json({
      detail: 'Speak to English is not configured on the server (missing GROQ_API_KEY).',
    });
  }

  try {
    const headers = { Authorization: `Bearer ${GROQ_API_KEY}` };
    const [transcribeRes, translateRes] = await Promise.all([
      fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers,
        body: buildGroqAudioForm(uploadedFile),
      }),
      fetch('https://api.groq.com/openai/v1/audio/translations', {
        method: 'POST',
        headers,
        body: buildGroqAudioForm(uploadedFile),
      }),
    ]);

    for (const [label, upstream] of [
      ['transcriptions', transcribeRes],
      ['translations', translateRes],
    ]) {
      if (!upstream.ok) {
        const errText = await upstream.text();
        const { httpStatus, safeMessage, detail } = formatGroqSpeechError(
          upstream.status,
          errText,
          GROQ_API_KEY,
        );
        console.warn(`[speech] Groq ${label} error (${upstream.status}): ${safeMessage}`);
        return res.status(httpStatus).json({ detail });
      }
    }

    const [transcribeData, translateData] = await Promise.all([
      transcribeRes.json(),
      translateRes.json(),
    ]);

    const originalText = String(transcribeData?.text || '').trim();
    const detectedLanguage = String(transcribeData?.language || '').trim() || 'Unknown';
    const englishText = String(translateData?.text || '').trim();

    if (!originalText && !englishText) {
      return res.status(422).json({
        detail: 'No speech was detected in the recording. Please speak clearly and try again.',
      });
    }

    return res.json({
      originalText: originalText || englishText,
      detectedLanguage,
      englishText: englishText || originalText,
    });
  } catch (err) {
    const safeErr = GROQ_API_KEY
      ? String(err?.message || err).split(GROQ_API_KEY).join('[REDACTED]')
      : String(err?.message || err);
    console.error('[speech] Error:', safeErr);
    return res.status(500).json({ detail: 'Could not process the audio recording right now.' });
  }
});

module.exports = router;

