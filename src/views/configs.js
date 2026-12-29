// BLACK TECH NET - all-configurations browser (search / filters / pagination)
// and the single configuration details page.
import { esc, humanSize, formatNumber, formatDate } from '../utils.js';
import { COUNTRIES } from '../countries.js';
import { icon, configCard, emptyState, pagination, flagImg } from './partials.js';

export const PROTOCOLS = ['OpenVPN', 'WireGuard', 'V2Ray', 'Shadowsocks', 'SSH Tunnel', 'HTTP Injector', 'Clash', 'HTTP Proxy', 'SOCKS5', 'Other'];

export function configurationsView(data) {
  const { rows, total, page, totalPages, q, protocol, country, sort, format } = data;

  const countryOptions = COUNTRIES
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => `<option value="${c.code}" ${country === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  const qs = (p) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (protocol) params.set('protocol', protocol);
    if (country) params.set('country', country);
    if (format) params.set('format', format);
    if (sort) params.set('sort', sort);
    if (p > 1) params.set('page', String(p));
    const s = params.toString();
    return `/configurations${s ? `?${s}` : ''}`;
  };

  return `
<div class="page-hero">
  <div class="container">
    <h1>VPN <span class="grad-text">Configurations</span></h1>
    <p class="muted">Browse, search and download admin-verified configuration files across all 54 African countries.</p>
    <form class="searchbar" method="get" action="/configurations">
      <div class="search-input-wrap">${icon('search')}<input class="search-input" type="search" name="q" value="${esc(q)}" placeholder="Search by country, name, protocol or file format…"></div>
      <select class="input select-sm" name="protocol">
        <option value="">All protocols</option>
        ${PROTOCOLS.map((p) => `<option ${protocol === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
      <select class="input select-sm" name="country">
        <option value="">All countries</option>
        ${countryOptions}
      </select>
      <select class="input select-sm" name="sort">
        <option value="newest" ${sort === 'newest' ? 'selected' : ''}>Newest uploads</option>
        <option value="downloads" ${sort === 'downloads' ? 'selected' : ''}>Most downloaded</option>
        <option value="title" ${sort === 'title' ? 'selected' : ''}>Name (A–Z)</option>
      </select>
      <button class="btn btn-primary" type="submit">${icon('search')} Search</button>
    </form>
    <p class="muted search-meta">${formatNumber(total)} configuration${total === 1 ? '' : 's'} found${q ? ` for “${esc(q)}”` : ''} · page ${page} of ${totalPages || 1}</p>
  </div>
</div>
<section class="section">
  <div class="container">
    ${rows.length
      ? `<div class="cards-grid">${rows.map((c) => configCard(c)).join('')}</div>
         ${pagination(page, totalPages, qs)}`
      : emptyState('search', 'No configurations match your search',
          'Try a different keyword, country or protocol filter — or browse all available configurations.',
          '/configurations', 'Reset filters')}
  </div>
</section>`;
}

export function configDetailsView(cfg, related, isFav, user) {
  const favBtn = user
    ? `<form method="post" action="/dashboard/favourites/${cfg.id}/toggle" class="inline-form">
         <button class="btn btn-ghost ${isFav ? 'fav-active' : ''}" type="submit">${icon('heart')} ${isFav ? 'In Favourites' : 'Add to Favourites'}</button>
       </form>`
    : `<a class="btn btn-ghost" href="/login?next=${encodeURIComponent(`/configurations/${cfg.slug}`)}">${icon('heart')} Add to Favourites</a>`;

  return `
<div class="detail-hero">
  <div class="container detail-hero-inner">
    ${flagImg(cfg, 'flag-xl')}
    <div class="detail-hero-body">
      <div class="detail-badges">
        <span class="badge badge-proto">${icon('shield-check')} ${esc(cfg.protocol)}</span>
        <span class="badge badge-gray">.${esc(cfg.file_format)}</span>
        ${cfg.featured ? `<span class="badge badge-amber">${icon('star')} Featured</span>` : ''}
      </div>
      <h1>${esc(cfg.title)}</h1>
      <p class="muted">${esc(cfg.country_name)} <span class="chip">${esc(String(cfg.country_code).toUpperCase())}</span> · uploaded ${formatDate(cfg.created_at)} · ${formatNumber(cfg.download_count)} downloads</p>
    </div>
    <div class="detail-download">
      <a class="btn btn-primary btn-lg" href="/download/${cfg.id}">${icon('download')} Download File</a>
      <span class="muted detail-size">${humanSize(cfg.file_size)}</span>
    </div>
  </div>
</div>
<section class="section">
  <div class="container detail-grid">
    <div class="detail-main">
      ${cfg.thumbnail ? `<div class="card detail-thumb reveal"><img src="/download/${cfg.id}/thumb" alt="${esc(cfg.title)} thumbnail" loading="lazy"></div>` : ''}
      <div class="card detail-card reveal">
        <h2>About this configuration</h2>
        <p>${esc(cfg.description)}</p>
      </div>
      <div class="card detail-card reveal">
        <h2>How to use this file</h2>
        <ol class="howto-list">
          <li>Download the <code>.${esc(cfg.file_format.toLowerCase())}</code> file to your device.</li>
          <li>Open your VPN client (${esc(cfg.compatibility)}).</li>
          <li>Import the file through “Import” or “Add configuration”.</li>
          <li>Connect — and enjoy a secure tunnel.</li>
        </ol>
      </div>
    </div>
    <aside class="detail-side">
      <div class="card detail-card reveal">
        <h2>File information</h2>
        <ul class="info-list">
          <li><span class="muted">Country</span><b>${esc(cfg.country_name)} ${cfg.country_emoji}</b></li>
          <li><span class="muted">Protocol</span><b>${esc(cfg.protocol)}</b></li>
          <li><span class="muted">File format</span><b>.${esc(cfg.file_format)}</b></li>
          <li><span class="muted">File size</span><b>${humanSize(cfg.file_size)}</b></li>
          <li><span class="muted">Uploaded by</span><b>Administrator</b></li>
          <li><span class="muted">Uploaded</span><b>${formatDate(cfg.created_at)}</b></li>
          <li><span class="muted">Updated</span><b>${formatDate(cfg.updated_at)}</b></li>
          <li><span class="muted">Downloads</span><b>${formatNumber(cfg.download_count)}</b></li>
          <li><span class="muted">Integrity</span><b class="checksum" title="SHA-256 checksum">${esc(cfg.checksum.slice(0, 16))}…</b></li>
        </ul>
        <div class="detail-actions">
          <a class="btn btn-primary btn-block" href="/download/${cfg.id}">${icon('download')} Download Now</a>
          ${favBtn}
          <a class="btn btn-ghost btn-block" href="/countries/${esc(cfg.country_code)}">${icon('globe')} More from ${esc(cfg.country_name)}</a>
        </div>
      </div>
      <div class="card detail-card reveal compat-card">
        <h2>Compatibility</h2>
        <p class="muted">${icon('mobile')} ${esc(cfg.compatibility)}</p>
      </div>
    </aside>
  </div>
</section>
${related.length ? `
<section class="section section-alt">
  <div class="container">
    <div class="section-head"><div><h2 class="section-title">More for <span class="grad-text">${esc(cfg.country_name)}</span></h2></div></div>
    <div class="cards-grid">${related.map((c) => configCard(c)).join('')}</div>
  </div>
</section>` : ''}`;
}
