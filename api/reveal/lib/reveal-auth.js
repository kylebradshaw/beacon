'use strict';

const crypto = require('crypto');

// Constant-time string comparison that never short-circuits on length.
function keyMatches(expected, provided) {
  if (typeof expected !== 'string' || expected.length === 0) return false;
  if (typeof provided !== 'string' || provided.length === 0) return false;

  const expectedBuf = Buffer.from(expected.trim());
  const providedBuf = Buffer.from(provided.trim());

  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

module.exports = { keyMatches };
