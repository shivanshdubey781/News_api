'use strict';

// Load .env before anything else
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const newsRoutes = require('./routes/news');
const aiRoutes = require('./routes/ai');
const casesRoutes = require('./routes/cases');
const { rateLimiter } = require('./middleware/rateLimit');

const app = express();
const PORT = process.env.PORT || 3005;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const IS_MOCK = process.env.USE_MOCKS === 'true';
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || 'http://72.61.250.120:3005,http://localhost:5173,http://localhost:3005')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

if (IS_PRODUCTION) {
  const required = ['INTERNAL_SERVICE_TOKEN', 'CORS_ORIGINS'];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing production environment variables: ${missing.join(', ')}`);
  if (process.env.INTERNAL_SERVICE_TOKEN.length < 32) throw new Error('INTERNAL_SERVICE_TOKEN must be at least 32 characters.');
  if (process.env.CORS_ORIGINS.includes('*')) throw new Error('Production CORS_ORIGINS cannot contain a wildcard.');
  if (process.env.USE_MOCKS !== 'false') throw new Error('Set USE_MOCKS=false in production.');
}

// ── Middleware ──────────────────────────────────────────────────────────────
app.set('trust proxy', process.env.TRUST_PROXY === 'true');
app.use(cors({
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimiter);

// Attach mock flag to every request
app.use((req, _res, next) => {
  req.isMock = IS_MOCK;
  next();
});

// ── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/news', newsRoutes);
app.use('/api/articles', newsRoutes);   // /api/articles/:id uses same router
app.use('/api/ai', aiRoutes);
app.use('/api/cases', casesRoutes);

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', mock: IS_MOCK, ts: new Date().toISOString() });
});

if (IS_PRODUCTION) {
  const clientDist = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false, fallthrough: true }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
}

// ── Error handler ────────────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  // Never leak stack traces or secrets in responses
  res.status(status).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] listening on 0.0.0.0:${PORT} | mock=${IS_MOCK}`);
});

module.exports = app;

