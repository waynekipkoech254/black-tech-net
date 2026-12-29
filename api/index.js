// BLACK TECH NET - Vercel serverless entry point.
// All non-static requests are routed here by vercel.json; static assets
// in /public (css, js, flags, images) are served directly by Vercel's CDN.
//
// Required Vercel environment variables:
//   TURSO_DATABASE_URL   libsql://…  (persistent hosted SQLite database)
//   TURSO_AUTH_TOKEN     Turso auth token
//   BLOB_READ_WRITE_TOKEN  (persistent object storage for uploaded files)
//   BASE_URL              https://<your-domain>
//   ADMIN_PASSWORD        administrator password (first boot only)
//   SEED_DEMO             "true" | "false"
import { getApp } from '../src/app.js';

const ready = getApp().catch((err) => {
  console.error('[boot] Vercel function initialisation failed:', err);
  throw err;
});

export default async function handler(req, res) {
  const app = await ready;
  await app.dispatch(req, res);
}
