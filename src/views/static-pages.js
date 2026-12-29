// BLACK TECH NET - static content pages: About, Contact, FAQ, Privacy, Terms.
import { esc } from '../utils.js';
import { config } from '../env.js';
import { icon, logoFull } from './partials.js';

export const FAQS = [
  {
    q: 'What is BLACK TECH NET?',
    a: 'BLACK TECH NET is a trusted library of VPN configuration files for African countries. Every file — OpenVPN, WireGuard, V2Ray, SSH tunnels, HTTP Injector packs and more — is uploaded, reviewed and malware-scanned by our administrator before publication.'
  },
  {
    q: 'Are the configuration files free to download?',
    a: 'Yes. Downloading configuration files from BLACK TECH NET is completely free. An account is optional — it only unlocks favourites and download history.'
  },
  {
    q: 'Why can’t I upload configuration files?',
    a: 'By design, BLACK TECH NET runs a strict administrator-controlled distribution model. Only the administrator can upload, edit or delete configuration files. This keeps every file verified, malware-free and trustworthy. Users browse, search and download only.'
  },
  {
    q: 'Which VPN protocols are supported?',
    a: 'We distribute files for OpenVPN (.ovpn), WireGuard (.conf), V2Ray/VMess (.json), SSH & SSL tunnels (.txt), HTTP Injector (.ehi), Clash (.yaml) and more.'
  },
  {
    q: 'Which countries are covered?',
    a: 'All 54 internationally recognized African countries — from Kenya, Nigeria, South Africa and Ghana to Egypt, Morocco, Ethiopia and Rwanda. Browse the Countries directory to see live availability.'
  },
  {
    q: 'How do I use a configuration file after downloading it?',
    a: 'Import the file into a compatible app: OpenVPN Connect for .ovpn files, the official WireGuard app for .conf files, v2rayNG for .json, and HTTP Injector for .ehi. Each configuration page lists its exact compatibility.'
  },
  {
    q: 'Are the files safe?',
    a: 'Every upload passes extension validation, size limits, magic-byte checks, binary-content heuristics and — when ClamAV is installed — a full antivirus scan. Files are also integrity-checked with SHA-256 checksums at every download.'
  },
  {
    q: 'Do I need an account to download?',
    a: 'No. Downloads work without an account. Registering gives you favourites, a personal download history and notification updates when new configurations arrive.'
  }
];

export function aboutView() {
  return `
<div class="page-hero">
  <div class="container">
    <h1>About <span class="grad-text">BLACK TECH NET</span></h1>
    <p class="muted">Our mission, our model, and why security comes first.</p>
  </div>
</div>
<section class="section"><div class="container prose">
  <div class="card about-hero-card">
    ${logoFull('about-logo')}
    <div>
      <h2>Connecting Africa Through Smart VPN Technology.</h2>
      <p class="muted">BLACK TECH NET exists to give every African internet user a single, trustworthy place to find working VPN configuration files for their country — without hunting through forums or risking malware.</p>
    </div>
  </div>
  <h2>Our mission</h2>
  <p>Digital access across Africa should be fast, private and safe. We organize admin-verified VPN configurations for all 54 African countries in one clean, mobile-friendly platform so that anyone — from Nairobi to Lagos to Cape Town — can get connected in seconds.</p>
  <h2>Why an administrator-controlled model?</h2>
  <p>Most configuration-sharing sites allow anyone to upload anything. That is an open door to malware, credential theft and broken files. BLACK TECH NET deliberately closes that door: <strong>only the administrator can upload, edit or remove configuration files</strong>. Every file is reviewed, scanned and integrity-checked before it is published. Users browse, search and download — nothing more, and that is the point.</p>
  <h2>What we promise</h2>
  <ul>
    <li>${icon('shield-check')} Every file passes malware scanning and SHA-256 integrity verification.</li>
    <li>${icon('globe')} Coverage of every African country, updated continuously.</li>
    <li>${icon('lock')} Passwords hashed, sessions encrypted, admin access rate-limited and logged.</li>
    <li>${icon('heart')} The platform stays free for the community.</li>
  </ul>
  <h2>Use responsibly</h2>
  <p>VPN technology is legal in most African countries, but regulations differ. Users are responsible for using configuration files in compliance with their local laws. BLACK TECH NET distributes configuration files for lawful privacy and connectivity purposes only.</p>
</div></section>`;
}

export function contactView() {
  return `
<div class="page-hero">
  <div class="container">
    <h1>Contact <span class="grad-text">Us</span></h1>
    <p class="muted">Questions, requests or feedback — we would love to hear from you.</p>
  </div>
</div>
<section class="section"><div class="container contact-wrap">
  <div class="contact-copy reveal">
    <h2 class="section-title">Talk to us</h2>
    <p class="muted">Request a configuration for your country, report a broken file, or tell us how we can improve.</p>
    <ul class="contact-list">
      <li>${icon('mail')} <a href="mailto:${esc(config.supportEmail)}">${esc(config.supportEmail)}</a></li>
      <li>${icon('clock')} We usually reply within 24 hours</li>
      <li>${icon('globe')} Serving all 54 African countries</li>
    </ul>
  </div>
  <form class="card form-card reveal" method="post" action="/contact">
    <div class="form-grid">
      <div class="field"><label for="cc-name">Name</label><input class="input" id="cc-name" name="name" required maxlength="80" placeholder="Your name"></div>
      <div class="field"><label for="cc-email">Email</label><input class="input" id="cc-email" name="email" type="email" required maxlength="120" placeholder="you@example.com"></div>
    </div>
    <div class="field"><label for="cc-subject">Subject</label>
      <select class="input" id="cc-subject" name="subject" required>
        <option value="">Select a topic…</option>
        <option>Configuration request</option>
        <option>Technical support</option>
        <option>Report a broken file</option>
        <option>Partnership</option>
        <option>Other</option>
      </select>
    </div>
    <div class="field"><label for="cc-message">Message</label><textarea class="input" id="cc-message" name="message" rows="5" required maxlength="3000" placeholder="How can we help?"></textarea></div>
    <input type="text" name="website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn btn-primary btn-block" type="submit">${icon('send')} Send Message</button>
  </form>
</div></section>`;
}

export function faqView(faqs = FAQS) {
  return `
<div class="page-hero">
  <div class="container">
    <h1>Frequently Asked <span class="grad-text">Questions</span></h1>
    <p class="muted">Everything you need to know about BLACK TECH NET.</p>
  </div>
</div>
<section class="section"><div class="container">
  <div class="faq-list">
    ${faqs.map((f) => `
    <details class="faq-item reveal">
      <summary>${esc(f.q)} ${icon('chevron-down')}</summary>
      <p class="muted">${esc(f.a)}</p>
    </details>`).join('')}
  </div>
  <div class="card cta-card">
    <h2>Still have a question?</h2>
    <p class="muted">Our team replies within 24 hours.</p>
    <a class="btn btn-primary" href="/contact">${icon('mail')} Contact Us</a>
  </div>
</div></section>`;
}

export function privacyView() {
  return `
<div class="page-hero">
  <div class="container">
    <h1>Privacy <span class="grad-text">Policy</span></h1>
    <p class="muted">How BLACK TECH NET collects, uses and protects your data. Last updated: December 2026.</p>
  </div>
</div>
<section class="section"><div class="container prose">
  <h2>1. Information we collect</h2>
  <p>If you register an account we store your username, email address and a scrypt hash of your password (we never store plaintext passwords). As you use the site we keep your download history and favourites so the service can function. Server logs record anonymized activity (action, timestamp, IP) for security auditing.</p>
  <h2>2. How we use it</h2>
  <ul>
    <li>To provide your account, download history and favourites.</li>
    <li>To detect abuse through rate limiting and activity logs.</li>
    <li>To send service notifications (new configurations, account updates).</li>
  </ul>
  <p>We do <strong>not</strong> sell, rent or share your personal data with third parties.</p>
  <h2>3. Cookies</h2>
  <p>We use a single session cookie to keep you logged in. It is HTTP-only, SameSite-protected and expires after 7 days or on logout. No advertising or tracking cookies are used.</p>
  <h2>4. Security</h2>
  <p>Passwords are hashed with scrypt. Sessions use opaque tokens hashed at rest. Administrative routes are protected by role-based access control, rate limiting and CSRF protections. Uploaded files are validated, malware-scanned and integrity-checked with SHA-256.</p>
  <h2>5. Configuration files</h2>
  <p>VPN configuration files distributed on this platform are uploaded solely by the administrator. Always verify the SHA-256 checksum shown on each configuration page if you re-obtain a file through other channels.</p>
  <h2>6. Your rights</h2>
  <p>You may edit your profile, change your password, or contact ${esc(config.supportEmail)} to request deletion of your account and personal data.</p>
  <h2>7. Changes</h2>
  <p>We may update this policy as the service evolves. Material changes will be announced on the site.</p>
</div></section>`;
}

export function termsView() {
  return `
<div class="page-hero">
  <div class="container">
    <h1>Terms &amp; <span class="grad-text">Conditions</span></h1>
    <p class="muted">The rules for using BLACK TECH NET. Last updated: December 2026.</p>
  </div>
</div>
<section class="section"><div class="container prose">
  <h2>1. Acceptance</h2>
  <p>By accessing BLACK TECH NET you agree to these terms. If you do not agree, please do not use the service.</p>
  <h2>2. The service</h2>
  <p>BLACK TECH NET distributes VPN configuration files for African countries. <strong>Uploads are restricted to the administrator.</strong> User accounts exist for browsing, downloading, favourites and history only — users cannot and will never be able to upload files.</p>
  <h2>3. Accounts</h2>
  <ul>
    <li>Provide accurate registration information and keep your password secret.</li>
    <li>You are responsible for activity under your account.</li>
    <li>Registration never grants administrative or upload privileges.</li>
    <li>We may suspend accounts that abuse the service.</li>
  </ul>
  <h2>4. Acceptable use</h2>
  <p>Do not use the service for unlawful purposes, do not attempt to gain unauthorized access to administrative areas, and do not attempt to circumvent rate limits or file-integrity controls. VPN technology is legal in most jurisdictions, but you are solely responsible for complying with your local laws when using the configuration files.</p>
  <h2>5. Configuration files — as is</h2>
  <p>Files are provided “as is”. While every file is administrator-verified and malware-scanned, we cannot guarantee uninterrupted compatibility with every network or client version. Verify checksums published on each configuration page.</p>
  <h2>6. Limitation of liability</h2>
  <p>To the maximum extent permitted by law, BLACK TECH NET is not liable for indirect, incidental or consequential damages arising from the use of the service or its files.</p>
  <h2>7. Changes &amp; termination</h2>
  <p>We may update these terms or discontinue parts of the service. Continued use after changes means acceptance of the new terms.</p>
  <h2>8. Contact</h2>
  <p>Questions about these terms: ${esc(config.supportEmail)}.</p>
</div></section>`;
}
