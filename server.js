#!/usr/bin/env node
// BLACK TECH NET - local / self-hosted entry point.
// Zero-dependency Node.js application: SQLite database, session auth,
// admin-controlled VPN configuration distribution for all 54 African countries.
// For Vercel serverless deployment, see api/index.js + vercel.json.
import http from 'node:http';
import { getApp } from './src/app.js';
import { config, VERSION } from './src/env.js';

const app = await getApp();

const server = http.createServer(app.dispatch);

// Graceful shutdown
process.on('SIGINT', () => { console.log('\n[shutdown] SIGINT — closing.'); server.close(() => process.exit(0)); });
process.on('SIGTERM', () => { console.log('\n[shutdown] SIGTERM — closing.'); server.close(() => process.exit(0)); });

server.listen(config.port, () => {
  console.log('──────────────────────────────────────────────────────');
  console.log('  BLACK TECH NET — Connecting Africa Through Smart VPN Technology');
  console.log(`  v${VERSION} · Node ${process.version} · zero dependencies`);
  console.log(`  Listening on  http://localhost:${config.port}`);
  console.log(`  Base URL      ${config.baseUrl}`);
  console.log('──────────────────────────────────────────────────────');
});
