// BLACK TECH NET - country directory (all 54 countries grouped by region)
// and the single country configuration page.
import { esc, formatNumber } from '../utils.js';
import { REGIONS } from '../countries.js';
import { icon, countryCard, configCard, emptyState, flagImg, protocolBadge } from './partials.js';

export function countriesView(rows) {
  const groups = REGIONS.map((region) => {
    const countries = rows.filter((r) => r.region === region);
    if (!countries.length) return '';
    const total = countries.reduce((a, c) => a + (c.config_count || 0), 0);
    return `
    <section class="region-group reveal" id="${region.toLowerCase().replace(/\s+/g, '-')}">
      <div class="region-head">
        <h3>${esc(region)}</h3>
        <span class="badge badge-gray">${countries.length} countries · ${formatNumber(total)} configurations</span>
      </div>
      <div class="countries-row">
        ${countries.map((c) => countryCard(c)).join('')}
      </div>
    </section>`;
  }).join('');

  return `
<div class="page-hero">
  <div class="container">
    <h1>African <span class="grad-text">Countries</span></h1>
    <p class="muted">All 54 internationally recognized African countries. Pick a country to view its VPN configuration files uploaded by the administrator.</p>
    <div class="chip-row">
      ${REGIONS.map((r) => `<a class="chip chip-link" href="#${r.toLowerCase().replace(/\s+/g, '-')}">${esc(r)}</a>`).join('')}
    </div>
  </div>
</div>
<section class="section">
  <div class="container">
    ${groups}
  </div>
</section>`;
}

export function countryView(country, configs) {
  const protocols = [...new Set(configs.map((c) => c.protocol))];
  const totalDl = configs.reduce((a, c) => a + c.download_count, 0);
  return `
<div class="country-hero">
  <div class="container country-hero-inner">
    ${flagImg(country, 'flag-xl')}
    <div class="country-hero-body">
      <h1>VPN Configurations for <span class="grad-text">${esc(country.name)}</span></h1>
      <p class="muted">${esc(country.region)} · Country code <span class="chip">${esc(country.code.toUpperCase())}</span> ${country.flag_emoji}</p>
      <div class="country-hero-stats">
        <span><b>${formatNumber(country.config_count)}</b> <span class="muted">configurations</span></span>
        <span><b>${formatNumber(totalDl)}</b> <span class="muted">downloads</span></span>
        <span><b>${protocols.length}</b> <span class="muted">protocols</span></span>
      </div>
      ${protocols.length ? `<div class="chip-row">${protocols.map((p) => protocolBadge(p)).join('')}</div>` : ''}
    </div>
  </div>
</div>
<section class="section">
  <div class="container">
    ${configs.length
      ? `<div class="cards-grid">${configs.map((c) => configCard(c)).join('')}</div>`
      : emptyState('globe', `No configurations for ${country.name} yet`,
          'The administrator hasn\u2019t published configuration files for this country yet. Check back soon — new files are added regularly.',
          '/configurations', 'Browse other countries')}
    <p class="back-link"><a href="/countries">${icon('chevron-left')} Back to all countries</a></p>
  </div>
</section>`;
}
