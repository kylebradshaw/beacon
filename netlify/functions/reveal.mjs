// Netlify port of api/reveal (Azure Functions original).
// Shares code derivation and key comparison with api/*/lib and their tests.
import { deriveCodeForDate, dateStringET } from '../../api/authenticate/lib/code-derivation.js';
import { keyMatches } from '../../api/reveal/lib/reveal-auth.js';

export const config = { path: '/api/reveal' };

// Stealth 404 — identical body for "wrong key", "no key", and "not configured"
// so the endpoint is indistinguishable from a route that doesn't exist.
function notFound() {
  return new Response('Not found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain' },
  });
}

export default async (req) => {
  const seed = process.env.AUTH_SEED;
  const revealKey = process.env.REVEAL_KEY;

  // If the reveal feature isn't configured, behave as if the route doesn't exist.
  if (!seed || !revealKey) {
    return notFound();
  }

  const provided = new URL(req.url).searchParams.get('key');
  if (!keyMatches(revealKey, provided ?? undefined)) {
    return notFound();
  }

  const now = new Date();
  const code = deriveCodeForDate(seed, now);
  const day = dateStringET(now);
  const shareUrl = `https://beacon.sdir.cc/?access=${code}`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Beacon access code</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.5 -apple-system, system-ui, sans-serif; margin: 0; padding: 2rem 1.25rem;
         display: flex; flex-direction: column; align-items: center; gap: 1.25rem; }
  .label { color: #6b7280; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.08em; }
  .code { font: 700 2.75rem/1.1 ui-monospace, "SF Mono", Menlo, monospace;
          letter-spacing: 0.05em; user-select: all; }
  .day { color: #6b7280; font-size: 0.95rem; }
  .share { width: 100%; max-width: 32rem; }
  .share input { width: 100%; box-sizing: border-box; padding: 0.75rem; font-size: 0.95rem;
                 font-family: ui-monospace, monospace; border: 1px solid #d1d5db; border-radius: 8px; }
  .hint { color: #9ca3af; font-size: 0.8rem; text-align: center; }
</style>
</head>
<body>
  <div class="label">Today's access code</div>
  <div class="code">${code}</div>
  <div class="day">${day} (America/New_York)</div>
  <div class="share">
    <div class="label" style="margin-bottom:0.4rem;">One-tap share link</div>
    <input type="text" readonly value="${shareUrl}" onclick="this.select()">
  </div>
  <div class="hint">Rotates daily at midnight ET. Tap a value to select it.</div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
