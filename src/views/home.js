// BLACK TECH NET - homepage: hero, featured, latest, most downloaded,
// popular countries, protocols, how it works, why us, FAQ, contact.
import { esc, formatNumber } from '../utils.js';
import { config } from '../env.js';
import { icon, configCard, countryCard, statCard, sectionHead, flagImg } from './partials.js';

export function homeView(data) {
  const { featured, latest, top, popularCountries, protocolCounts, stats, faqs } = data;
  return `
<section class="hero">
  <canvas id="netCanvas" aria-hidden="true"></canvas>
  <div class="hero-glow" aria-hidden="true"></div>
  <div class="container hero-inner">
    <span class="hero-badge reveal">${icon('globe')} 54 African Countries · ${formatNumber(stats.totalConfigs)} Verified Configs</span>
    <h1 class="hero-title reveal">Your Gateway to <span class="grad-text">African VPN</span> Configurations.</h1>
    <p class="hero-sub reveal">Discover and download VPN configuration files for countries across Africa. Admin-verified, malware-scanned and always free — from Nairobi to Cape Town, Lagos to Cairo.</p>
    <div class="hero-cta reveal">
      <a class="btn btn-primary btn-lg" href="/configurations">${icon('search')} Search Configurations</a>
      <a class="btn btn-ghost btn-lg" href="/countries">${icon('globe')} Explore Countries</a>
    </div>
    <div class="hero-stats reveal">
      <div class="hero-stat"><b>${formatNumber(stats.totalConfigs)}</b><span>Configurations</span></div>
      <div class="hero-stat"><b>54</b><span>Countries</span></div>
      <div class="hero-stat"><b>${formatNumber(stats.totalDownloads)}</b><span>Downloads</span></div>
      <div class="hero-stat"><b>${stats.protocols}</b><span>VPN Protocols</span></div>
    </div>
  </div>
</section>

${featured.length ? `
<section class="section">
  <div class="container">
    ${sectionHead(`Featured <span class="grad-text">Configurations</span>`, 'Hand-picked by our administrator for speed and reliability.', '/configurations', 'View all')}
    <div class="cards-grid">
      ${featured.map((c) => configCard(c)).join('')}
    </div>
  </div>
</section>` : ''}

<section class="section section-alt">
  <div class="container">
    ${sectionHead('Latest <span class="grad-text">Uploads</span>', 'Fresh configuration files added by the administrator.', '/configurations?sort=newest', 'Newest first')}
    <div class="cards-grid">
      ${latest.map((c) => configCard(c)).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    ${sectionHead('Most <span class="grad-text">Downloaded</span>', 'The configurations the community trusts the most.', '/configurations?sort=downloads', 'Full ranking')}
    <div class="top-list">
      ${top.map((c, i) => `
      <a class="card top-row reveal" href="/configurations/${esc(c.slug)}">
        <span class="top-rank">${i + 1}</span>
        ${flagImg(c)}
        <div class="top-info">
          <b>${esc(c.title)}</b>
          <span class="muted">${esc(c.country_name)} · ${esc(c.protocol)}</span>
        </div>
        <span class="top-dl">${icon('download')} ${formatNumber(c.download_count)}</span>
        <span class="top-go">${icon('chevron-right')}</span>
      </a>`).join('')}
    </div>
  </div>
</section>

<section class="section section-alt">
  <div class="container">
    ${sectionHead('Popular <span class="grad-text">Countries</span>', 'Where the community is downloading the most.', '/countries', 'All 54 countries')}
    <div class="countries-row">
      ${popularCountries.map((c) => countryCard(c)).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    ${sectionHead('Available <span class="grad-text">VPN Protocols</span>', 'Every major protocol, one platform.')}
    <div class="proto-grid">
      ${protocolCounts.map((p) => `
      <a class="card proto-card reveal" href="/configurations?protocol=${encodeURIComponent(p.protocol)}">
        <span class="proto-icon">${icon(p.icon)}</span>
        <div class="proto-body">
          <b>${esc(p.protocol)}</b>
          <span class="muted">${esc(p.blurb)}</span>
        </div>
        <span class="badge badge-mini">${formatNumber(p.count)} file${p.count === 1 ? '' : 's'}</span>
      </a>`).join('')}
    </div>
  </div>
</section>

<section class="section section-alt">
  <div class="container">
    ${sectionHead('How It <span class="grad-text">Works</span>', 'From choosing your country to a working tunnel in four steps.')}
    <div class="steps-grid">
      ${[
        ['globe', 'Pick your country', 'Browse all 54 African countries and open your country page.'],
        ['filter', 'Choose a configuration', 'Filter by protocol, compare sizes and download counts.'],
        ['download', 'Download instantly', 'One click — the verified file downloads to your device.'],
        ['shield-check', 'Import & connect', 'Load the file into your VPN app and connect. Done.']
      ].map(([ic, t, d], i) => `
      <div class="card step-card reveal">
        <span class="step-num">0${i + 1}</span>
        <span class="step-icon">${icon(ic)}</span>
        <h3>${t}</h3>
        <p class="muted">${d}</p>
      </div>`).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    ${sectionHead('Why Choose <span class="grad-text">BLACK TECH NET</span>', 'Built for Africa. Built for security.')}
    <div class="why-grid">
      ${[
        ['shield-check', 'Admin-Verified Files', 'Every configuration is uploaded, reviewed and malware-scanned by our administrator. No community uploads — ever.'],
        ['globe', 'All 54 Countries', 'Complete coverage of the African continent, from Algeria to South Africa, Cape Verde to Somalia.'],
        ['layers', 'Every Major Protocol', 'OpenVPN, WireGuard, V2Ray, SSH, HTTP Injector, Clash and more in one organized library.'],
        ['bolt', 'Built for Mobile', 'Lightweight, data-friendly pages designed for African mobile networks.'],
        ['lock', 'Privacy First', 'Hashed passwords, encrypted sessions and integrity-checked downloads. We never sell your data.'],
        ['heart', 'Always Free', 'Download without limits, subscriptions or hidden fees.']
      ].map(([ic, t, d]) => `
      <div class="card why-card reveal">
        <span class="why-icon">${icon(ic)}</span>
        <h3>${t}</h3>
        <p class="muted">${d}</p>
      </div>`).join('')}
    </div>
  </div>
</section>

<section class="section section-alt" id="faq">
  <div class="container">
    ${sectionHead('Frequently Asked <span class="grad-text">Questions</span>', '', '/faq', 'All questions')}
    <div class="faq-list">
      ${faqs.map((f) => `
      <details class="faq-item reveal">
        <summary>${esc(f.q)} ${icon('chevron-down')}</summary>
        <p class="muted">${f.a}</p>
      </details>`).join('')}
    </div>
  </div>
</section>

<section class="section" id="contact">
  <div class="container contact-wrap">
    <div class="contact-copy reveal">
      <h2 class="section-title">Get in <span class="grad-text">Touch</span></h2>
      <p class="muted">Questions, a configuration request for your country, or partnership ideas? Send us a message — we usually reply within 24 hours.</p>
      <ul class="contact-list">
        <li>${icon('mail')} <a href="mailto:${esc(config.supportEmail)}">${esc(config.supportEmail)}</a></li>
        <li>${icon('clock')} Replies within 24 hours</li>
        <li>${icon('shield')} Admin-verified support</li>
      </ul>
    </div>
    <form class="card form-card reveal" method="post" action="/contact">
      <div class="form-grid">
        <div class="field"><label for="cf-name">Name</label><input class="input" id="cf-name" name="name" required maxlength="80" placeholder="Your name"></div>
        <div class="field"><label for="cf-email">Email</label><input class="input" id="cf-email" name="email" type="email" required maxlength="120" placeholder="you@example.com"></div>
      </div>
      <div class="field"><label for="cf-subject">Subject</label>
        <select class="input" id="cf-subject" name="subject" required>
          <option value="">Select a topic…</option>
          <option>Configuration request</option>
          <option>Technical support</option>
          <option>Report a broken file</option>
          <option>Partnership</option>
          <option>Other</option>
        </select>
      </div>
      <div class="field"><label for="cf-message">Message</label><textarea class="input" id="cf-message" name="message" rows="4" required maxlength="3000" placeholder="How can we help?"></textarea></div>
      <input type="text" name="website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="btn btn-primary btn-block" type="submit">${icon('send')} Send Message</button>
    </form>
  </div>
</section>`;
}
