'use strict';

const crypto = require('crypto');

const ET_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function dateStringET(date) {
  const parts = ET_FORMATTER.formatToParts(date);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
}

function deriveCodeForDate(seed, date) {
  const dayString = dateStringET(date);
  const hmac = crypto.createHmac('sha256', Buffer.from(seed, 'hex'));
  hmac.update('day:' + dayString);
  const hash = hmac.digest();
  const truncated = hash.readUInt32BE(0);
  const hex = truncated.toString(16).toUpperCase().padStart(8, '0');
  return `BEACON-${hex.slice(0, 4)}-${hex.slice(4)}`;
}

module.exports = { deriveCodeForDate, dateStringET };
