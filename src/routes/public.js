// BLACK TECH NET - public routes: home, countries, configurations browser,
// configuration details, static pages, contact form, sitemap & robots.
import { get, all, run, logActivity, dbMode } from '../db.js';
import { renderPage } from '../views/layout.js';
import { homeView } from '../views/home.js';
import { countriesView, countryView } from '../views/countries.js';
import { configurationsView, configDetailsView } from '../views/configs.js';
import { aboutView, contactView, faqView, privacyView, termsView, FAQS } from '../views/static-pages.js';
import { config } from '../env.js';
import { esc, clampInt, likeEscape } from '../utils.js';
import { HttpError } from '../http.js';
import { COUNTRY_BY_CODE } from '../countries.js';

const CFG_SELECT = `
  SELECT c.id, c.slug, c.title, c.protocol, c.file_format, c.file_size, c.description,
         c.compatibility, c.thumbnail, c.checksum, c.published, c.featured, c.download_count,
         c.created_at, c.updated_at,
         co.code AS country_code, co.name AS country_name, co.flag_emoji AS country_emoji
  FROM configurations c JOIN countries co ON co.id = c.country_id`;

const PROTOCOL_BLURBS = {
  OpenVPN: 'The classic. AES-encrypted, works everywhere.',
  WireGuard: 'Modern, fast and battery-friendly.',
  V2Ray: 'VMess/VLESS over WebSocket + TLS.',
  Shadowsocks: 'Lightweight encrypted SOCKS proxy.',
  'SSH Tunnel': 'SSH & SSL payloads for tunnel apps.',
  'HTTP Injector': 'Ready-to-import .ehi packs.',
  Clash: 'Rule-based proxy configs (.yaml).',
  'HTTP Proxy': 'Simple HTTP proxy endpoints.',
  SOCKS5: 'Raw SOCKS5 proxy lists.',
  Other: 'Additional & mixed formats.'
};

export function registerPublicRoutes(app) {
  // ------------------------------------------------------------------ home
  app.get('/', async (ctx) => {
    const stats = {
      totalConfigs: (await get('SELECT COUNT(*) c FROM configurations WHERE published=1')).c,
      totalDownloads: (await get('SELECT COALESCE(SUM(download_count),0) s FROM configurations WHERE published=1')).s,
      protocols: new Set((await all('SELECT protocol FROM configurations WHERE published=1')).map((r) => r.protocol)).size || 10
    };
    const featured = await all(`${CFG_SELECT} WHERE c.published=1 AND c.featured=1 ORDER BY c.download_count DESC LIMIT 6`);
    const latest = await all(`${CFG_SELECT} WHERE c.published=1 ORDER BY c.created_at DESC LIMIT 8`);
    const top = await all(`${CFG_SELECT} WHERE c.published=1 ORDER BY c.download_count DESC LIMIT 8`);
    const popularCountries = await all(`
      SELECT co.*, COUNT(c.id) AS config_count,
             COALESCE(GROUP_CONCAT(DISTINCT c.protocol), '') AS protocols
      FROM countries co JOIN configurations c ON c.country_id = co.id AND c.published=1
      GROUP BY co.id ORDER BY SUM(c.download_count) DESC LIMIT 6`);
    const protoRows = await all(`
      SELECT protocol, COUNT(*) AS count FROM configurations WHERE published=1
      GROUP BY protocol ORDER BY count DESC`);
    const protocolCounts = Object.keys(PROTOCOL_BLURBS).map((p) => ({
      protocol: p,
      count: protoRows.find((r) => r.protocol === p)?.count || 0,
      blurb: PROTOCOL_BLURBS[p],
      icon: { OpenVPN: 'shield-check', WireGuard: 'lock', V2Ray: 'code', Shadowsocks: 'cpu', 'SSH Tunnel': 'terminal', 'HTTP Injector': 'bolt', Clash: 'layers', 'HTTP Proxy': 'wifi', SOCKS5: 'server', Other: 'globe' }[p]
    })).filter((p) => p.count > 0 || ['OpenVPN', 'WireGuard', 'V2Ray', 'SSH Tunnel', 'HTTP Injector'].includes(p.protocol));

    ctx.html(renderPage(ctx, {
      title: 'BLACK TECH NET — Your Gateway to African VPN Configurations',
      description: 'Discover and download admin-verified VPN configuration files for countries across Africa. OpenVPN, WireGuard, V2Ray, SSH and more — all 54 African countries, one platform.',
      content: homeView({ featured, latest, top, popularCountries, protocolCounts, stats, faqs: FAQS.slice(0, 6) }),
      activeNav: 'home'
    }));
  });

  // ------------------------------------------------------------- countries
  app.get('/countries', async (ctx) => {
    const rows = await all(`
      SELECT co.*, COUNT(c.id) AS config_count,
             COALESCE(GROUP_CONCAT(DISTINCT CASE WHEN c.published=1 THEN c.protocol END), '') AS protocols
      FROM countries co
      LEFT JOIN configurations c ON c.country_id = co.id
      GROUP BY co.id
      ORDER BY co.name`);
    ctx.html(renderPage(ctx, {
      title: 'African Countries — Browse VPN Configurations | BLACK TECH NET',
      description: 'VPN configuration files for all 54 African countries: Kenya, Nigeria, South Africa, Ghana, Tanzania, Uganda, Egypt, Morocco and more.',
      content: countriesView(rows),
      activeNav: 'countries'
    }));
  });

  app.get('/countries/:code', async (ctx) => {
    const code = String(ctx.params.code || '').toLowerCase();
    const country = COUNTRY_BY_CODE[code];
    if (!country) throw new HttpError(404, 'Country not found');
    const row = await get(`
      SELECT co.*, COUNT(c.id) AS config_count
      FROM countries co LEFT JOIN configurations c ON c.country_id = co.id AND c.published=1
      WHERE co.code = ? GROUP BY co.id`, code);
    const configs = await all(`${CFG_SELECT} WHERE c.published=1 AND co.code = ? ORDER BY c.download_count DESC`, code);
    ctx.html(renderPage(ctx, {
      title: `${country.name} VPN Configurations | BLACK TECH NET`,
      description: `Download admin-verified VPN configuration files for ${country.name}: OpenVPN, WireGuard, V2Ray, SSH tunnels and more.`,
      content: countryView({ ...row, ...country }, configs),
      activeNav: 'countries'
    }));
  });

  // ---------------------------------------------------- configurations list
  app.get('/configurations', async (ctx) => {
    const q = (ctx.query.get('q') || '').trim().slice(0, 80);
    const protocol = (ctx.query.get('protocol') || '').slice(0, 30);
    const country = (ctx.query.get('country') || '').toLowerCase().slice(0, 2);
    const format = (ctx.query.get('format') || '').toUpperCase().slice(0, 8);
    const sort = ['newest', 'downloads', 'title'].includes(ctx.query.get('sort')) ? ctx.query.get('sort') : 'newest';
    const page = clampInt(ctx.query.get('page'), 1, 500, 1);
    const perPage = 12;

    const where = ['c.published = 1'];
    const params = [];
    if (q) {
      const like = `%${likeEscape(q)}%`;
      where.push(`(c.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR c.protocol LIKE ? ESCAPE '\\' OR c.file_format LIKE ? ESCAPE '\\' OR co.code LIKE ? ESCAPE '\\')`);
      params.push(like, like, like, like, like);
    }
    if (protocol) { where.push('c.protocol = ?'); params.push(protocol); }
    if (country && COUNTRY_BY_CODE[country]) { where.push('co.code = ?'); params.push(country); }
    if (format) { where.push('c.file_format = ?'); params.push(format); }
    const whereSql = where.join(' AND ');
    const orderBy = sort === 'downloads' ? 'c.download_count DESC, c.created_at DESC' : sort === 'title' ? 'c.title COLLATE NOCASE ASC' : 'c.created_at DESC';

    const total = (await get(`SELECT COUNT(*) c FROM configurations c JOIN countries co ON co.id = c.country_id WHERE ${whereSql}`, ...params)).c;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const rows = await all(`${CFG_SELECT} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      ...params, perPage, (page - 1) * perPage);

    ctx.html(renderPage(ctx, {
      title: q ? `Search “${q}” — VPN Configurations | BLACK TECH NET` : 'All VPN Configurations | BLACK TECH NET',
      description: 'Browse, search and filter VPN configuration files for Africa by country, protocol, file format, newest uploads and most downloaded.',
      content: configurationsView({ rows, total, page: Math.min(page, totalPages), totalPages, q, protocol, country, sort, format }),
      activeNav: 'configurations'
    }));
  });

  // ------------------------------------------------- configuration details
  app.get('/configurations/:slug', async (ctx) => {
    const cfg = await get(`${CFG_SELECT} WHERE c.slug = ? AND c.published = 1`, String(ctx.params.slug || ''));
    if (!cfg) throw new HttpError(404, 'Configuration not found');
    const related = await all(`${CFG_SELECT} WHERE c.published=1 AND co.code = ? AND c.id != ? ORDER BY c.download_count DESC LIMIT 3`,
      cfg.country_code, cfg.id);
    let isFav = false;
    if (ctx.user) {
      isFav = !!(await get('SELECT 1 FROM favorites WHERE user_id = ? AND config_id = ?', ctx.user.id, cfg.id));
    }
    ctx.html(renderPage(ctx, {
      title: `${cfg.title} — ${cfg.country_name} ${cfg.protocol} Config | BLACK TECH NET`,
      description: `Download ${cfg.title}: ${cfg.protocol} configuration for ${cfg.country_name}. ${cfg.description}`.slice(0, 200),
      content: configDetailsView(cfg, related, isFav, ctx.user),
      activeNav: 'configurations',
      ogType: 'article'
    }));
  });

  // ---------------------------------------------------------- static pages
  const staticPage = (path, title, description, view, activeNav) => {
    app.get(path, async (ctx) => ctx.html(renderPage(ctx, { title, description, content: view(), activeNav })));
  };
  staticPage('/about', 'About Us | BLACK TECH NET', 'Learn about BLACK TECH NET — our mission to connect Africa through smart VPN technology with admin-verified configuration files.', aboutView, 'about');
  staticPage('/contact', 'Contact Us | BLACK TECH NET', 'Get in touch with BLACK TECH NET for configuration requests, technical support or partnerships.', contactView, 'contact');
  staticPage('/faq', 'Frequently Asked Questions | BLACK TECH NET', 'Answers to common questions about BLACK TECH NET VPN configurations, downloads, protocols and security.', faqView, 'faq');
  staticPage('/privacy', 'Privacy Policy | BLACK TECH NET', 'How BLACK TECH NET collects, uses and protects your personal data.', privacyView, '');
  staticPage('/terms', 'Terms & Conditions | BLACK TECH NET', 'Terms of service for using BLACK TECH NET — VPN configuration distribution for Africa.', termsView, '');

  // --------------------------------------------------------- contact form
  app.post('/contact', async (ctx) => {
    const { fields } = await ctx.body();
    // Honeypot: bots fill the hidden "website" field
    if ((fields.website || '').trim()) { ctx.redirect('/contact'); return; }
    const name = String(fields.name || '').trim().slice(0, 80);
    const email = String(fields.email || '').trim().toLowerCase().slice(0, 120);
    const subject = String(fields.subject || 'Other').trim().slice(0, 80);
    const message = String(fields.message || '').trim().slice(0, 3000);
    if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ctx.flash('error', 'Please fill in all contact fields with a valid email.');
      ctx.redirect('/contact');
      return;
    }
    await run('INSERT INTO contact_messages (name, email, subject, message, created_at) VALUES (?,?,?,?,?)',
      name, email, subject, message, new Date().toISOString());
    await logActivity(null, 'contact_message', `Contact form: ${subject}`, ctx.ip);
    ctx.flash('success', 'Message sent! Our team will get back to you within 24 hours.');
    ctx.redirect('/contact');
  });

  // ------------------------------------------------------------- SEO files
  app.get('/sitemap.xml', async (ctx) => {
    const statics = ['', '/countries', '/configurations', '/about', '/contact', '/faq', '/privacy', '/terms'];
    const countryUrls = (await all('SELECT code FROM countries')).map((r) => `/countries/${r.code}`);
    const configUrls = (await all('SELECT slug, updated_at FROM configurations WHERE published = 1'))
      .map((r) => `  <url><loc>${config.baseUrl}/configurations/${r.slug}</loc><lastmod>${r.updated_at.slice(0, 10)}</lastmod></url>`);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...statics, ...countryUrls].map((u) => `  <url><loc>${config.baseUrl}${u}</loc></url>`).join('\n')}
${configUrls.join('\n')}
</urlset>`;
    ctx.res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    ctx.res.end(xml);
  });

  app.get('/robots.txt', (ctx) => {
    const base = config.baseUrl;
    ctx.res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    ctx.res.end(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /download/*/thumb\n\nSitemap: ${base}/sitemap.xml\n`);
  });

  // --------------------------------------------------------- JSON search API
  app.get('/api/configurations', async (ctx) => {
    const q = (ctx.query.get('q') || '').trim().slice(0, 80);
    const protocol = (ctx.query.get('protocol') || '').slice(0, 30);
    const limit = clampInt(ctx.query.get('limit'), 1, 50, 20);
    const where = ['c.published = 1'];
    const params = [];
    if (q) {
      const like = `%${likeEscape(q)}%`;
      where.push(`(c.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR c.protocol LIKE ? ESCAPE '\\')`);
      params.push(like, like, like);
    }
    if (protocol) { where.push('c.protocol = ?'); params.push(protocol); }
    const rows = await all(`
      SELECT c.id, c.slug, c.title, c.protocol, c.file_format, c.file_size, c.download_count, c.created_at,
             co.code AS country_code, co.name AS country_name
      FROM configurations c JOIN countries co ON co.id = c.country_id
      WHERE ${where.join(' AND ')} ORDER BY c.created_at DESC LIMIT ?`, ...params, limit);
    ctx.json({ results: rows, count: rows.length });
  });

  // ------------------------------------------------------------- health check
  app.get('/healthz', async (ctx) => {
    try {
      const configs = (await get('SELECT COUNT(*) c FROM configurations WHERE published=1')).c;
      const countries = (await get('SELECT COUNT(*) c FROM countries')).c;
      ctx.json({ status: 'ok', database: dbMode(), configs: Number(configs), countries: Number(countries), time: new Date().toISOString() });
    } catch (e) {
      ctx.json({ status: 'error', database: dbMode(), error: String(e.message || e) }, 500);
    }
  });
}
