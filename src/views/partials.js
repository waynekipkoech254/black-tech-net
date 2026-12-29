// BLACK TECH NET - reusable UI partials: icons, logo, flags, cards, pagination.
import { esc, truncate, humanSize, formatNumber, formatDate } from '../utils.js';

export function icon(name, cls = '') {
  return `<svg class="icon ${cls}" aria-hidden="true" focusable="false"><use href="/img/icons.svg#${name}"></use></svg>`;
}

export function logoMark(cls = '') {
  return `<svg class="logo-mark ${cls}" viewBox="0 0 64 64" role="img" aria-label="BLACK TECH NET logo">
<defs>
<linearGradient id="btn-g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#00a8ff"/><stop offset="1" stop-color="#8b5cf6"/>
</linearGradient>
</defs>
<path d="M32 3 57 12v19c0 15.5-11 25.4-25 30C18 56.4 7 46.5 7 31V12Z" fill="#0b0e17" stroke="url(#btn-g)" stroke-width="2.6"/>
<path d="M22 25.5 32 18.5l10 7M22 25.5l5.5 12.5M42 25.5 36.5 38M27.5 38 32 18.5M36.5 38l-9 0" stroke="url(#btn-g)" stroke-width="1.6" fill="none" opacity=".75"/>
<g fill="url(#btn-g)">
<circle cx="32" cy="18.5" r="3.2"/>
<circle cx="22" cy="25.5" r="2.4"/>
<circle cx="42" cy="25.5" r="2.4"/>
<circle cx="27.5" cy="38" r="2.4"/>
<circle cx="36.5" cy="38" r="2.4"/>
</g>
<path d="M27.5 38 32 45.5 36.5 38" stroke="url(#btn-g)" stroke-width="1.6" fill="none" opacity=".85"/>
<circle cx="32" cy="45.5" r="3" fill="url(#btn-g)"/>
</svg>`;
}

export function logoWord() {
  return `<span class="brand-word"><span class="brand-black">BLACK&nbsp;TECH</span> <span class="brand-net">NET</span></span>`;
}

export function flashHtml(ctx) {
  const f = ctx.consumeFlash();
  if (!f) return '';
  const map = {
    success: { cls: 'alert-success', ic: 'check' },
    error: { cls: 'alert-error', ic: 'alert' },
    info: { cls: 'alert-info', ic: 'info' }
  };
  const m = map[f.type] || map.info;
  return `<div class="container"><div class="alert ${m.cls}" role="status">${icon(m.ic)}<span>${esc(f.message)}</span></div></div>`;
}

/** Country flag image with graceful emoji fallback (JS swaps on error). */
export function flagImg(country, cls = 'flag-img') {
  if (!country?.country_code && !country?.code) return `<span class="${cls} flag-emoji" aria-hidden="true">🏳️</span>`;
  const code = country.country_code || country.code;
  const name = country.country_name || country.name;
  const emoji = country.country_emoji || country.emoji || '🏳️';
  return `<img class="${cls}" src="/flags/${esc(code)}.svg" alt="Flag of ${esc(name)}" width="48" height="36" loading="lazy" data-emoji="${emoji}">`;
}

const PROTOCOL_ICONS = {
  OpenVPN: 'shield-check', WireGuard: 'lock', V2Ray: 'code', Shadowsocks: 'cpu',
  'SSH Tunnel': 'terminal', 'HTTP Injector': 'bolt', Clash: 'layers',
  'HTTP Proxy': 'wifi', SOCKS5: 'server', Other: 'globe'
};

export function protocolIcon(p) {
  return PROTOCOL_ICONS[p] || 'globe';
}

export function protocolBadge(p) {
  return `<span class="badge badge-proto">${icon(protocolIcon(p))} ${esc(p)}</span>`;
}

/** Configuration card used across home, country, list & favourites pages. */
export function configCard(cfg, opts = {}) {
  return `<article class="card config-card reveal">
  <div class="config-top">
    ${flagImg(cfg)}
    <div class="config-id">
      <h3 class="config-title"><a href="/configurations/${esc(cfg.slug)}">${esc(cfg.title)}</a></h3>
      <div class="config-sub"><span class="chip">${esc(String(cfg.country_code).toUpperCase())}</span><span class="muted">${esc(cfg.country_name)}</span></div>
    </div>
    ${protocolBadge(cfg.protocol)}
  </div>
  <p class="config-desc">${esc(truncate(cfg.description, 120))}</p>
  <ul class="meta-grid">
    <li>${icon('file')}<span class="muted">Format</span><b>.${esc(cfg.file_format)}</b></li>
    <li>${icon('database')}<span class="muted">Size</span><b>${humanSize(cfg.file_size)}</b></li>
    <li>${icon('clock')}<span class="muted">Uploaded</span><b>${formatDate(cfg.created_at)}</b></li>
    <li>${icon('download')}<span class="muted">Downloads</span><b>${formatNumber(cfg.download_count)}</b></li>
  </ul>
  <div class="config-actions">
    <a class="btn btn-primary btn-block" href="/download/${cfg.id}" title="Download ${esc(cfg.title)}">${icon('download')} Download</a>
    <a class="btn btn-ghost btn-icon" href="/configurations/${esc(cfg.slug)}" aria-label="View configuration details">${icon('eye')}</a>
    ${opts.favButton || ''}
  </div>
</article>`;
}

export function countryCard(c) {
  const protocols = (c.protocols || '').split(',').filter(Boolean);
  return `<a class="card country-card reveal" href="/countries/${esc(c.code)}">
  ${flagImg(c, 'flag-lg')}
  <div class="country-info">
    <h3>${esc(c.name)}</h3>
    <div class="country-sub"><span class="chip">${esc(c.code.toUpperCase())}</span><span class="muted">${esc(c.region)}</span></div>
    <div class="country-stats">
      <strong>${formatNumber(c.config_count)}</strong> <span class="muted">configuration${c.config_count === 1 ? '' : 's'}</span>
    </div>
    <div class="proto-chips">${protocols.slice(0, 3).map((p) => `<span class="badge badge-mini">${esc(p)}</span>`).join('')}${protocols.length > 3 ? `<span class="badge badge-mini">+${protocols.length - 3}</span>` : ''}</div>
  </div>
  <span class="country-go">${icon('arrow-right')}</span>
</a>`;
}

export function statCard(ic, label, value, cls = '') {
  return `<div class="card stat-card reveal ${cls}">
  <span class="stat-icon">${icon(ic)}</span>
  <div><b class="stat-value">${value}</b><span class="stat-label">${esc(label)}</span></div>
</div>`;
}

export function pagination(page, totalPages, makeHref) {
  if (totalPages <= 1) return '';
  let items = '';
  const win = [];
  for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) win.push(p);
  if (win[0] > 1) {
    items += `<a class="page-link" href="${makeHref(1)}">1</a>`;
    if (win[0] > 2) items += `<span class="page-dots">…</span>`;
  }
  for (const p of win) {
    items += p === page
      ? `<span class="page-link active" aria-current="page">${p}</span>`
      : `<a class="page-link" href="${makeHref(p)}">${p}</a>`;
  }
  if (win[win.length - 1] < totalPages) {
    if (win[win.length - 1] < totalPages - 1) items += `<span class="page-dots">…</span>`;
    items += `<a class="page-link" href="${makeHref(totalPages)}">${totalPages}</a>`;
  }
  return `<nav class="pagination" aria-label="Pagination">
    ${page > 1 ? `<a class="page-link page-nav" href="${makeHref(page - 1)}" aria-label="Previous page">${icon('chevron-left')}</a>` : ''}
    ${items}
    ${page < totalPages ? `<a class="page-link page-nav" href="${makeHref(page + 1)}" aria-label="Next page">${icon('chevron-right')}</a>` : ''}
  </nav>`;
}

export function emptyState(ic, title, sub, ctaHref, ctaLabel) {
  return `<div class="empty-state">
  <span class="empty-icon">${icon(ic)}</span>
  <h3>${esc(title)}</h3>
  <p class="muted">${esc(sub)}</p>
  ${ctaHref ? `<a class="btn btn-primary" href="${ctaHref}">${ctaLabel || 'Browse'}</a>` : ''}
</div>`;
}

export function sectionHead(title, sub, linkHref, linkLabel) {
  return `<div class="section-head reveal">
  <div>
    <h2 class="section-title">${title}</h2>
    ${sub ? `<p class="section-sub">${sub}</p>` : ''}
  </div>
  ${linkHref ? `<a class="btn btn-ghost btn-sm" href="${linkHref}">${linkLabel} ${icon('arrow-right')}</a>` : ''}
</div>`;
}
