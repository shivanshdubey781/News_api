'use strict';

const rateLimit = require('express-rate-limit');

exports.rateLimiter = rateLimit({
  windowMs: 60 * 1000,   // 1 minute
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' },
});

// Stricter limiter for quota-consuming Groq audio endpoints
exports.speechRateLimiter = rateLimit({
  windowMs: 60 * 1000,   // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    detail: 'Too many speech requests. Please wait a minute and try again.',
    error: 'Too many speech requests. Please wait a minute and try again.',
  },
});

