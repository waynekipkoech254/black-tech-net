// BLACK TECH NET - Vercel serverless entry point (catch-all function).
// All non-static requests are routed here by vercel.json; static assets
// in /public (css, js, flags, images) are served directly by Vercel's CDN.
//
// The rewrite forwards each path as /api/<original-path>, so this file
// matches every route. The prefix is stripped before dispatching to the app.
//
// Required Vercel environment variables:
//   TURSO_DATABASE_URL     libsql://…  (persistent hosted SQLite database)
//   TURSO_AUTH_TOKEN       Turso auth token
//   BLOB_READ_WRITE_TOKEN  (persistent object storage for uploaded files)
//   BASE_URL               https://<your-domain>
//   ADMIN_PASSWORD         administrator password (first boot only)
//   SEED_DEMO              "true" | "false"
import { getApp } from '../src/app.js';

const ready = getApp().catch((err) => {
  console.error('[boot] Vercel function initialisation failed:', err);
  throw err;
});

export default async function handler(req, res) {
  // Normalise: the rewrite forwards "/x/y" as "/api/x/y" -> restore "/x/y".
  console.log('[btn-debug] handler entry req.url =', JSON.stringify(req.url));
  const url = req.url || '/';
  const qi = url.indexOf('?');
  const path = qi === -1 ? url : url.slice(0, qi);
  const query = qi === -1 ? '' : url.slice(qi);
  if (path === '/api' || path === '/api/' || path === '/api/root' || path === '/api/index') {
    req.url = '/' + query;
  } else if (path.startsWith('/api/')) {
    req.url = path.slice(4) + query;
  }
  console.log('[btn-debug] after normalise req.url =', JSON.stringify(req.url));
  const app = await ready;
  await app.dispatch(req, res);
}
