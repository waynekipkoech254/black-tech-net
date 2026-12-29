// BLACK TECH NET - base HTML layout with SEO, Open Graph, nav and footer.
import { config, assetVersion } from '../env.js';
import { esc } from '../utils.js';
import { icon, logoMark, logoWord, flashHtml } from './partials.js';

const V = `?v=${assetVersion}`; // cache-busting key (see src/env.js)

const NAV_LINKS = [
  { href: '/', label: 'Home', key: 'home' },
  { href: '/countries', label: 'Countries', key: 'countries' },
  { href: '/configurations', label: 'Configurations', key: 'configurations' },
  { href: '/about', label: 'About', key: 'about' },
  { href: '/faq', label: 'FAQ', key: 'faq' },
  { href: '/contact', label: 'Contact', key: 'contact' }
];

export function renderPage(ctx, page) {
  const {
    title,
    description = 'Discover and download admin-verified VPN configuration files for countries across Africa. OpenVPN, WireGuard, V2Ray, SSH and more.',
    content,
    activeNav = '',
    scripts = [],
    ogType = 'website',
    noIndex = false
  } = page;
  const canonical = `${config.baseUrl}${ctx.path === '/' ? '/' : ctx.path}`;
  const ogImage = `${config.baseUrl}/images/logo.jpg`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#05060a">
${noIndex ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta property="og:site_name" content="BLACK TECH NET">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:secure_url" content="${esc(ogImage)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="702">
<meta property="og:image:height" content="702">
<meta property="og:image:alt" content="BLACK TECH NET logo — Connecting Africa Through Smart VPN Technology">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" type="image/png" sizes="64x64" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preload" as="image" href="/images/logo.jpg${V}" fetchpriority="high">
<link rel="stylesheet" href="/css/style.css${V}">
</head>
<body>
<div id="splash" class="splash" aria-hidden="true">
  <canvas id="splashCanvas"></canvas>
  <div class="splash-glow" aria-hidden="true"></div>
  <div class="splash-inner">
    <div class="splash-logo-wrap">
      <img class="splash-logo-img" src="/images/logo.jpg${V}" alt="BLACK TECH NET — Connecting Africa Through Smart VPN Technology" width="702" height="702" decoding="async">
    </div>
    <div class="splash-loader">
      <p class="splash-sub">Loading your experience...</p>
      <div class="splash-bar"><div class="splash-bar-fill" id="splashBar"></div></div>
      <div class="splash-meta">
        <span class="splash-pct" id="splashPct">0%</span>
        <span class="splash-loading-text">LOADING<span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></span>
      </div>
    </div>
  </div>
</div>
<noscript><style>#splash{display:none!important}</style></noscript>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="container nav-wrap">
    <a class="brand" href="/" aria-label="BLACK TECH NET home">
      ${logoMark('brand-mark')}${logoWord()}
    </a>
    <nav class="nav-links" id="navLinks" aria-label="Main navigation">
      ${NAV_LINKS.map((l) => `<a href="${l.href}" class="${activeNav === l.key ? 'active' : ''}">${l.label}</a>`).join('')}
    </nav>
    <div class="nav-cta">
      ${ctx.user
        ? `<a class="nav-user" href="${ctx.user.role === 'admin' ? '/admin' : '/dashboard'}" title="My dashboard">${icon('user')} <span>${esc(ctx.user.username)}</span></a>
           <form method="post" action="/logout" class="inline-form"><button class="btn btn-ghost btn-sm" type="submit">${icon('logout')}<span class="hide-sm"> Logout</span></button></form>`
        : `<a class="btn btn-ghost btn-sm" href="/login">${icon('lock')} Login</a>
           <a class="btn btn-primary btn-sm" href="/register">Register</a>`}
    </div>
    <button class="burger" id="navBurger" aria-label="Toggle menu" aria-expanded="false" aria-controls="navLinks">
      <span></span><span></span><span></span>
    </button>
  </div>
</header>
<main id="main">
${flashHtml(ctx)}
${content}
</main>
<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="brand" href="/">${logoMark('brand-mark')}${logoWord()}</a>
        <p>${esc(config.tagline)}. A trusted library of admin-verified VPN configuration files for all 54 African countries.</p>
        <div class="footer-social">
          <span class="chip" aria-hidden="true">🇰🇪</span><span class="chip" aria-hidden="true">🇳🇬</span><span class="chip" aria-hidden="true">🇿🇦</span><span class="chip" aria-hidden="true">🇬🇭</span><span class="chip" aria-hidden="true">🇹🇿</span><span class="chip" aria-hidden="true">🇪🇬</span>
        </div>
      </div>
      <div>
        <h4>Explore</h4>
        <a href="/configurations">All Configurations</a>
        <a href="/countries">African Countries</a>
        <a href="/configurations?sort=downloads">Most Downloaded</a>
        <a href="/configurations?sort=newest">Latest Uploads</a>
      </div>
      <div>
        <h4>Popular Countries</h4>
        <a href="/countries/ke">Kenya</a>
        <a href="/countries/ng">Nigeria</a>
        <a href="/countries/za">South Africa</a>
        <a href="/countries/gh">Ghana</a>
        <a href="/countries/tz">Tanzania</a>
        <a href="/countries/ug">Uganda</a>
      </div>
      <div>
        <h4>Company</h4>
        <a href="/about">About Us</a>
        <a href="/contact">Contact Us</a>
        <a href="/faq">FAQ</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms &amp; Conditions</a>
      </div>
    </div>
    <div class="footer-bottom">
      <p>© ${new Date().getFullYear()} BLACK TECH NET. All rights reserved.</p>
      <p>Made with <span class="pulse">❤</span> for Africa · <a href="/sitemap.xml">Sitemap</a></p>
    </div>
  </div>
</footer>
<script src="/js/main.js${V}" defer></script>
${scripts.map((s) => `<script src="${s}" defer></script>`).join('\n')}
</body>
</html>`;
}
