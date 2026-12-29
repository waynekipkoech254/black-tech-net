// BLACK TECH NET - application factory shared by the local server (server.js)
// and the Vercel serverless handler (api/index.js).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './http.js';
import { initDb, dbMode } from './db.js';
import { attachUser } from './auth.js';
import { storageInfo } from './storage.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerAuthRoutes } from './routes/auth-routes.js';
import { registerUserRoutes } from './routes/user-routes.js';
import { registerAdminRoutes } from './routes/admin-routes.js';
import { registerDownloadRoutes } from './routes/download.js';
import { renderPage } from './views/layout.js';
import { icon } from './views/partials.js';
import { esc } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const publicDir = path.join(__dirname, '..', 'public');

// ---- 404 / error pages -----------------------------------------------------
function notFoundPage(ctx) {
  ctx.html(renderPage(ctx, {
    title: 'Page Not Found | BLACK TECH NET',
    description: 'The page you are looking for does not exist.',
    activeNav: '',
    noIndex: true,
    content: `
<div class="container error-page">
  <span class="error-code">404</span>
  <h1>Page not found</h1>
  <p class="muted">The page you are looking for was moved, removed or never existed.</p>
  <div class="hero-cta">
    <a class="btn btn-primary" href="/configurations">${icon('search')} Browse Configurations</a>
    <a class="btn btn-ghost" href="/countries">${icon('globe')} Explore Countries</a>
  </div>
</div>`
  }), 404);
}

function errorPage(ctx, err, status) {
  const titles = { 403: 'Access denied', 404: 'Page not found', 410: 'No longer available', 429: 'Slow down' };
  ctx.html(renderPage(ctx, {
    title: `Error ${status} | BLACK TECH NET`,
    description: 'An error occurred.',
    activeNav: '',
    noIndex: true,
    content: `
<div class="container error-page">
  <span class="error-code">${status}</span>
  <h1>${titles[status] || 'Something went wrong'}</h1>
  <p class="muted">${esc(err instanceof Error ? err.message : 'Something went wrong on our side. Please try again.')}</p>
  <div class="hero-cta">
    <a class="btn btn-primary" href="/">${icon('home')} Back to Homepage</a>
    <a class="btn btn-ghost" href="/contact">${icon('mail')} Report a Problem</a>
  </div>
</div>`
  }), status);
}

// ---- app singleton -----------------------------------------------------------
let appInstance = null;

export async function getApp() {
  if (!appInstance) {
    await initDb();
    appInstance = createApp({
      publicDir,
      notFoundHandler: notFoundPage,
      errorHandler: errorPage,
      middleware: (ctx) => attachUser(ctx) // resolve the logged-in user for every request
    });
    registerPublicRoutes(appInstance);
    registerAuthRoutes(appInstance);
    registerUserRoutes(appInstance);
    registerAdminRoutes(appInstance);
    registerDownloadRoutes(appInstance);
    console.log(`[boot] App ready · database: ${dbMode()} · storage: ${storageInfo()}`);
  }
  return appInstance;
}
