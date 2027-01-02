// BLACK TECH NET - Vercel serverless entry point (catch-all function).
// All non-static requests are routed here by vercel.json; static assets
// in /public (css, js, flags, images) are served directly by Vercel's CDN.
//
// Routing: the Node preset proxies server.js with original paths, and
// direct /api/* requests arrive with their full path. Both forms are
// normalised below before dispatching to the app.
//
// Database persistence (in priority order):
//   1. TURSO_DATABASE_URL + TURSO_AUTH_TOKEN  -> hosted Turso/libSQL
//   2. BLOB_READ_WRITE_TOKEN (default here)   -> encrypted SQLite in Vercel
//      Blob, survives instance recycling (see src/blob-db.js)
//   3. Ephemeral /tmp file (last resort - data resets on cold start)
//
// Required Vercel environment variables:
//   BLOB_READ_WRITE_TOKEN  (persistent object storage for uploaded files)
//   BASE_URL               https://<your-domain>
//   ADMIN_PASSWORD         administrator password (first boot only)
//   SEED_DEMO              "true" | "false"
import { getApp } from '../src/app.js';

let appPromise = null;
function ready() {
  if (!appPromise) {
    appPromise = getApp().catch((err) => {
      console.error('[boot] Vercel function initialisation failed:', err);
      appPromise = null; // allow the next cold request to retry booting
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  // Normalise: "/x/y" may arrive as "/api/x/y" -> restore the original path.
  // The app's own JSON API lives at /api/configurations, so only strip the
  // prefix when it is not that route (preserved below).
  const url = req.url || '/';
  const qi = url.indexOf('?');
  const path = qi === -1 ? url : url.slice(0, qi);
  const query = qi === -1 ? '' : url.slice(qi);
  if (path === '/api' || path === '/api/' || path === '/api/root' || path === '/api/index') {
    req.url = '/' + query;
  } else if (path.startsWith('/api/') && !path.startsWith('/api/configurations')) {
    req.url = path.slice(4) + query;
  }
  try {
    const app = await ready();
    await app.dispatch(req, res);
  } catch (err) {
    console.error('[handler]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (!res.writableEnded) res.end('BLACK TECH NET is temporarily unavailable. Please try again in a moment.');
  }
}
