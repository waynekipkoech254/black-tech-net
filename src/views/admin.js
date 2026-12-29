// BLACK TECH NET - administrator dashboard views: layout, overview stats,
// upload workflow, configuration management, users, activity log, messages.
import { esc, formatNumber, formatDate, timeAgo, humanSize } from '../utils.js';
import { COUNTRIES } from '../countries.js';
import { PROTOCOLS } from './configs.js';
import { assetVersion } from '../env.js';
import { icon, flagImg, logoMark, emptyState } from './partials.js';
import { ALLOWED_CONFIG_EXTS, ALLOWED_IMAGE_EXTS, MAX_CONFIG_SIZE, MAX_IMAGE_SIZE } from '../security.js';

const ADMIN_NAV = [
  { href: '/admin', key: 'overview', label: 'Overview', ic: 'chart' },
  { href: '/admin/upload', key: 'upload', label: 'Upload Configuration', ic: 'upload' },
  { href: '/admin/configurations', key: 'configs', label: 'Manage Configurations', ic: 'file' },
  { href: '/admin/users', key: 'users', label: 'Users', ic: 'users' },
  { href: '/admin/activity', key: 'activity', label: 'Activity Log', ic: 'activity' },
  { href: '/admin/messages', key: 'messages', label: 'Messages', ic: 'inbox' }
];

export function renderAdmin(ctx, page) {
  const { title, content, active = '', unreadMessages = 0 } = page;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Admin · BLACK TECH NET</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#05060a">
<link rel="icon" type="image/png" sizes="64x64" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="stylesheet" href="/css/style.css?v=${assetVersion}">
</head>
<body class="admin-body">
<a class="skip-link" href="#main">Skip to content</a>
<div class="admin-shell">
  <aside class="admin-side">
    <a class="brand" href="/admin">${logoMark('brand-mark')}${`<span class="brand-word"><span class="brand-black">BTN</span> <span class="brand-net">ADMIN</span></span>`}</a>
    <nav class="admin-nav" aria-label="Admin navigation">
      ${ADMIN_NAV.map((n) => `<a href="${n.href}" class="${active === n.key ? 'active' : ''}">${icon(n.ic)}<span>${n.label}</span>${n.key === 'messages' && unreadMessages ? `<span class="badge badge-notif">${unreadMessages}</span>` : ''}</a>`).join('')}
    </nav>
    <div class="admin-side-foot">
      <a href="/" target="_self">${icon('globe')} View Website</a>
      <form method="post" action="/logout"><button type="submit">${icon('logout')} Log out (${esc(ctx.user?.username || 'admin')})</button></form>
    </div>
  </aside>
  <div class="admin-main-wrap">
    ${(() => { const f = ctx.consumeFlash(); return f ? `<div class="alert alert-${f.type === 'success' ? 'success' : f.type === 'error' ? 'error' : 'info'} admin-flash">${icon(f.type === 'success' ? 'check' : f.type === 'error' ? 'alert' : 'info')}<span>${esc(f.message)}</span></div>` : ''; })()}
    <main id="main" class="admin-main">${content}</main>
  </div>
</div>
<script src="/js/main.js?v=${assetVersion}" defer></script>
<script src="/js/admin.js?v=${assetVersion}" defer></script>
</body>
</html>`;
}

// ----------------------------------------------------------------- overview
export function adminOverviewView(d) {
  const maxCountryCount = Math.max(1, ...d.byCountry.map((r) => r.count));
  return `
<div class="page-head">
  <h1>Dashboard <span class="grad-text">Overview</span></h1>
  <p class="muted">Platform statistics and recent activity.</p>
</div>
<div class="stat-grid stat-grid-6">
  <div class="card stat-card">${icon('users')}<div><b class="stat-value">${formatNumber(d.totalUsers)}</b><span class="stat-label">Registered users</span></div></div>
  <div class="card stat-card">${icon('file')}<div><b class="stat-value">${formatNumber(d.totalConfigs)}</b><span class="stat-label">Configurations</span></div></div>
  <div class="card stat-card">${icon('eye')}<div><b class="stat-value">${formatNumber(d.publishedConfigs)}</b><span class="stat-label">Published</span></div></div>
  <div class="card stat-card">${icon('download')}<div><b class="stat-value">${formatNumber(d.totalDownloads)}</b><span class="stat-label">Total downloads</span></div></div>
  <div class="card stat-card">${icon('globe')}<div><b class="stat-value">${formatNumber(d.activeCountries)}</b><span class="stat-label">Countries active</span></div></div>
  <div class="card stat-card">${icon('star')}<div><b class="stat-value">${formatNumber(d.featured)}</b><span class="stat-label">Featured</span></div></div>
</div>
<div class="admin-cols">
  <div class="card admin-panel">
    <h2>${icon('chart')} Configurations by country</h2>
    <div class="bar-chart">
      ${d.byCountry.map((r) => `
      <div class="bar-row">
        <span class="bar-label">${esc(r.name)}</span>
        <div class="bar-track"><div class="bar-fill" style="--pct:${Math.max(6, Math.round((r.count / maxCountryCount) * 100))}%"></div></div>
        <span class="bar-value">${formatNumber(r.count)}</span>
      </div>`).join('')}
    </div>
  </div>
  <div class="card admin-panel">
    <h2>${icon('download')} Most downloaded files</h2>
    <ol class="top-mini">
      ${d.topConfigs.map((c) => `<li><a href="/admin/configurations/${c.id}/edit">${esc(c.title)}</a> <span class="badge badge-mini">${formatNumber(c.download_count)} dl</span></li>`).join('')}
    </ol>
    <hr class="soft">
    <h2>${icon('send')} Broadcast a notification</h2>
    <form method="post" action="/admin/broadcast" class="broadcast-form">
      <div class="field"><label for="bc-title">Title</label><input class="input" id="bc-title" name="title" required maxlength="100" placeholder="e.g. New Kenya configs available"></div>
      <div class="field"><label for="bc-msg">Message</label><textarea class="input" id="bc-msg" name="message" rows="2" required maxlength="400" placeholder="Sent to every registered user"></textarea></div>
      <button class="btn btn-primary btn-sm" type="submit">${icon('bell')} Send to all users</button>
    </form>
  </div>
</div>
<div class="card admin-panel">
  <h2>${icon('activity')} Recent website activity</h2>
  ${d.recentActivity.length ? `<ul class="activity-list">
    ${d.recentActivity.map((a) => `<li><span class="act-ic">${icon(ACT_ICONS[a.action] || 'activity')}</span><div><b>${esc(ACT_LABELS[a.action] || a.action)}</b> <span class="muted">${esc(a.details || '')}</span><br><span class="muted">${a.username ? `by ${esc(a.username)} · ` : ''}${timeAgo(a.created_at)}</span></div></li>`).join('')}
  </ul>` : '<p class="muted">No activity recorded yet.</p>'}
</div>`;
}

export const ACT_ICONS = {
  user_registered: 'user', user_login: 'user', login_failed: 'alert', logout: 'logout',
  admin_login: 'shield', config_uploaded: 'upload', config_updated: 'edit', config_deleted: 'trash',
  config_published: 'eye', config_unpublished: 'eye', config_featured: 'star', config_unfeatured: 'star',
  file_replaced: 'refresh', config_downloaded: 'download', unauthorized_admin_access: 'alert',
  contact_message: 'mail', password_changed: 'key', password_reset: 'key', user_promoted: 'users',
  user_demoted: 'users', user_suspended: 'power', broadcast: 'bell', integrity_failure: 'alert',
  admin_account_created: 'shield', favourite_added: 'heart'
};
export const ACT_LABELS = {
  user_registered: 'User registered', user_login: 'User logged in', login_failed: 'Failed login attempt',
  logout: 'Logged out', admin_login: 'Administrator signed in', config_uploaded: 'Configuration uploaded',
  config_updated: 'Configuration updated', config_deleted: 'Configuration deleted',
  config_published: 'Configuration published', config_unpublished: 'Configuration unpublished',
  config_featured: 'Configuration featured', config_unfeatured: 'Un-featured configuration',
  file_replaced: 'File replaced', config_downloaded: 'Configuration downloaded',
  unauthorized_admin_access: 'Blocked admin access attempt', contact_message: 'Contact message received',
  password_changed: 'Password changed', password_reset: 'Password reset', user_promoted: 'User promoted to admin',
  user_demoted: 'Admin demoted to user', user_suspended: 'Account status changed', broadcast: 'Notification broadcast',
  integrity_failure: 'File integrity failure', admin_account_created: 'Administrator account created',
  favourite_added: 'Favourite added'
};

// ------------------------------------------------------------------- upload
export function adminUploadView(data = {}) {
  const { countries = COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name)), form = {} } = data;
  return `
<div class="page-head">
  <h1>Upload <span class="grad-text">Configuration</span></h1>
  <p class="muted">Publish a new VPN configuration file. Files are validated and malware-scanned before storage.</p>
</div>
<form class="card admin-panel upload-form" method="post" action="/admin/configurations" enctype="multipart/form-data" id="uploadForm">
  <div class="form-grid">
    <div class="field">
      <label for="up-country">African country *</label>
      <select class="input" id="up-country" name="country" required>
        <option value="">Select country…</option>
        ${countries.map((c) => `<option value="${c.code}" data-emoji="${c.emoji}" ${form.country === c.code ? 'selected' : ''}>${esc(c.name)} (${c.code.toUpperCase()})</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label for="up-protocol">VPN protocol *</label>
      <select class="input" id="up-protocol" name="protocol" required>
        <option value="">Select protocol…</option>
        ${PROTOCOLS.map((p) => `<option ${form.protocol === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
    </div>
  </div>
  <div class="field">
    <label for="up-title">Configuration title *</label>
    <input class="input" id="up-title" name="title" required minlength="5" maxlength="120" value="${esc(form.title || '')}" placeholder="e.g. Safaricom Express — OpenVPN Tunnel">
  </div>
  <div class="field">
    <label for="up-desc">Description *</label>
    <textarea class="input" id="up-desc" name="description" rows="3" required maxlength="2000" placeholder="What makes this configuration good? Network, encryption, speed notes…">${esc(form.description || '')}</textarea>
  </div>
  <div class="field">
    <label for="up-compat">Compatibility information *</label>
    <input class="input" id="up-compat" name="compatibility" required maxlength="200" value="${esc(form.compatibility || '')}" placeholder="e.g. OpenVPN Connect (Android, iOS, Windows)">
  </div>
  <div class="form-grid">
    <div class="field">
      <label for="up-file">Configuration file *</label>
      <input class="input input-file" id="up-file" name="file" type="file" required accept="${ALLOWED_CONFIG_EXTS.join(',')}">
      <p class="form-hint">${icon('info')} Allowed: ${ALLOWED_CONFIG_EXTS.join(', ')} · max ${humanSize(MAX_CONFIG_SIZE)}</p>
    </div>
    <div class="field">
      <label for="up-thumb">Thumbnail (optional)</label>
      <input class="input input-file" id="up-thumb" name="thumbnail" type="file" accept="${ALLOWED_IMAGE_EXTS.join(',')}">
      <p class="form-hint">${icon('info')} PNG / JPG / WEBP / GIF · max ${humanSize(MAX_IMAGE_SIZE)}</p>
    </div>
  </div>
  <div class="check-row">
    <label class="check"><input type="checkbox" name="published" value="1" ${form.published !== false ? 'checked' : ''}> Publish immediately (visible to users)</label>
    <label class="check"><input type="checkbox" name="featured" value="1" ${form.featured ? 'checked' : ''}> Feature on homepage</label>
  </div>
  <div class="form-actions">
    <button class="btn btn-primary btn-lg" type="submit">${icon('upload')} Upload &amp; Save Configuration</button>
  </div>
</form>
<div class="card admin-panel upload-workflow">
  <h2>${icon('info')} Upload workflow</h2>
  <ol>
    <li>Select the African country and VPN protocol.</li>
    <li>Enter the title, description and compatibility notes.</li>
    <li>Choose the configuration file (and optional thumbnail).</li>
    <li>Click <b>Upload &amp; Save</b> — the file is validated, scanned and stored.</li>
    <li>Published files appear on the public site immediately.</li>
  </ol>
</div>`;
}

// -------------------------------------------------------- manage configs
export function adminConfigsView(d) {
  const { rows, q, country, page, totalPages, countries } = d;
  const qs = (p) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (country) params.set('country', country);
    if (p > 1) params.set('page', String(p));
    return `/admin/configurations${params.toString() ? `?${params}` : ''}`;
  };
  return `
<div class="page-head">
  <h1>Manage <span class="grad-text">Configurations</span></h1>
  <p class="muted">${formatNumber(d.total)} total · edit, publish, feature, replace files or delete.</p>
  <a class="btn btn-primary" href="/admin/upload">${icon('plus')} New Upload</a>
</div>
<form class="admin-filter" method="get" action="/admin/configurations">
  <div class="search-input-wrap">${icon('search')}<input class="search-input" type="search" name="q" value="${esc(q)}" placeholder="Search title, country or protocol…"></div>
  <select class="input select-sm" name="country">
    <option value="">All countries</option>
    ${countries.map((c) => `<option value="${c.code}" ${country === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
  </select>
  <button class="btn btn-ghost" type="submit">${icon('filter')} Filter</button>
</form>
${rows.length ? `
<div class="card table-wrap">
  <table class="table admin-table">
    <thead><tr><th>Configuration</th><th>Protocol</th><th>Size</th><th>Downloads</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>
    ${rows.map((r) => `<tr>
      <td class="cfg-cell">
        ${flagImg(r, 'flag-img flag-sm')}
        <div><a href="/configurations/${esc(r.slug)}" class="cfg-link"><b>${esc(r.title)}</b></a>
        <span class="muted">${esc(r.country_name)} · .${esc(r.file_format)} · ${formatDate(r.created_at)}</span></div>
      </td>
      <td><span class="badge badge-mini">${esc(r.protocol)}</span></td>
      <td class="muted">${humanSize(r.file_size)}</td>
      <td><b>${formatNumber(r.download_count)}</b></td>
      <td>${r.published
        ? `<span class="badge badge-green">Published</span>`
        : `<span class="badge badge-gray">Draft</span>`}
        ${r.featured ? ` <span class="badge badge-amber">${icon('star')}</span>` : ''}</td>
      <td class="actions-cell">
        <a class="btn btn-ghost btn-sm" href="/admin/configurations/${r.id}/edit" title="Edit">${icon('edit')}</a>
        <form class="inline-form" method="post" action="/admin/configurations/${r.id}/${r.published ? 'unpublish' : 'publish'}"><button class="btn btn-ghost btn-sm" title="${r.published ? 'Unpublish' : 'Publish'}" type="submit">${icon(r.published ? 'eye' : 'power')}</button></form>
        <form class="inline-form" method="post" action="/admin/configurations/${r.id}/${r.featured ? 'unfeature' : 'feature'}"><button class="btn btn-ghost btn-sm" title="${r.featured ? 'Remove feature' : 'Feature'}" type="submit">${icon('star')}</button></form>
        <a class="btn btn-ghost btn-sm" href="/download/${r.id}" title="Download">${icon('download')}</a>
        <form class="inline-form" method="post" action="/admin/configurations/${r.id}/delete" data-confirm="Permanently delete “${esc(r.title)}”? The file and its download link will be removed."><button class="btn btn-danger btn-sm" title="Delete" type="submit">${icon('trash')}</button></form>
      </td>
    </tr>`).join('')}
    </tbody>
  </table>
</div>
${pageLinks(page, totalPages, qs)}` : `
<div class="card">${emptyState('file', 'No configurations found', 'Upload your first configuration file or adjust the filters.', '/admin/upload', 'Upload Configuration')}</div>`}`;
}

function pageLinks(page, totalPages, makeHref) {
  if (totalPages <= 1) return '';
  let out = '<nav class="pagination admin-pagination">';
  for (let p = 1; p <= totalPages; p++) {
    out += p === page ? `<span class="page-link active">${p}</span>` : `<a class="page-link" href="${makeHref(p)}">${p}</a>`;
  }
  return out + '</nav>';
}

export function adminEditView(cfg, countries) {
  return `
<div class="page-head">
  <h1>Edit <span class="grad-text">Configuration</span></h1>
  <p class="muted">${esc(cfg.title)} · ${formatNumber(cfg.download_count)} downloads · SHA-256 <code>${esc(cfg.checksum.slice(0, 24))}…</code></p>
  <a class="btn btn-ghost" href="/admin/configurations">${icon('chevron-left')} Back</a>
</div>
<div class="admin-cols">
<form class="card admin-panel" method="post" action="/admin/configurations/${cfg.id}">
  <h2>${icon('edit')} Configuration information</h2>
  <div class="form-grid">
    <div class="field">
      <label for="ed-country">Country</label>
      <select class="input" id="ed-country" name="country">
        ${countries.map((c) => `<option value="${c.code}" ${cfg.country_code === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label for="ed-protocol">Protocol</label>
      <select class="input" id="ed-protocol" name="protocol">
        ${PROTOCOLS.map((p) => `<option ${cfg.protocol === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
    </div>
  </div>
  <div class="field"><label for="ed-title">Title</label><input class="input" id="ed-title" name="title" required minlength="5" maxlength="120" value="${esc(cfg.title)}"></div>
  <div class="field"><label for="ed-desc">Description</label><textarea class="input" id="ed-desc" name="description" rows="3" required maxlength="2000">${esc(cfg.description)}</textarea></div>
  <div class="field"><label for="ed-compat">Compatibility</label><input class="input" id="ed-compat" name="compatibility" required maxlength="200" value="${esc(cfg.compatibility)}"></div>
  <div class="check-row">
    <label class="check"><input type="checkbox" name="published" value="1" ${cfg.published ? 'checked' : ''}> Published (visible to users)</label>
    <label class="check"><input type="checkbox" name="featured" value="1" ${cfg.featured ? 'checked' : ''}> Featured on homepage</label>
  </div>
  <div class="form-actions"><button class="btn btn-primary" type="submit">${icon('check')} Save Changes</button></div>
</form>
<div class="admin-cols-inner">
  <form class="card admin-panel" method="post" action="/admin/configurations/${cfg.id}/file" enctype="multipart/form-data">
    <h2>${icon('refresh')} Replace configuration file</h2>
    <p class="muted">Current: <code>${esc(cfg.original_filename)}</code> (${humanSize(cfg.file_size)}, .${esc(cfg.file_format)})</p>
    <div class="field">
      <label for="ed-file">New configuration file</label>
      <input class="input input-file" id="ed-file" name="file" type="file" required accept="${ALLOWED_CONFIG_EXTS.join(',')}">
    </div>
    <button class="btn btn-primary" type="submit">${icon('upload')} Replace File</button>
  </form>
  <div class="card admin-panel danger-zone">
    <h2>${icon('alert')} Danger zone</h2>
    <p class="muted">Deleting removes the file, its download link, download records and favourites permanently.</p>
    <form method="post" action="/admin/configurations/${cfg.id}/delete" data-confirm="Permanently delete “${esc(cfg.title)}”?">
      <button class="btn btn-danger" type="submit">${icon('trash')} Delete Configuration</button>
    </form>
  </div>
</div>
</div>`;
}

// ------------------------------------------------------------------- users
export function adminUsersView(rows, page, totalPages, q) {
  return `
<div class="page-head">
  <h1>User <span class="grad-text">Management</span></h1>
  <p class="muted">${formatNumber(page.total)} registered accounts. Promote, reset, suspend or delete.</p>
</div>
<form class="admin-filter" method="get" action="/admin/users">
  <div class="search-input-wrap">${icon('search')}<input class="search-input" type="search" name="q" value="${esc(q)}" placeholder="Search username or email…"></div>
  <button class="btn btn-ghost" type="submit">${icon('filter')} Search</button>
</form>
<div class="card table-wrap">
  <table class="table admin-table">
    <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Downloads</th><th>Actions</th></tr></thead>
    <tbody>
    ${rows.map((u) => `<tr>
      <td><b>${esc(u.username)}</b><br><span class="muted">${esc(u.email)}</span></td>
      <td>${u.role === 'admin' ? `<span class="badge badge-purple">${icon('shield')} Admin</span>` : '<span class="badge badge-gray">User</span>'}</td>
      <td>${u.is_active ? '<span class="badge badge-green">Active</span>' : '<span class="badge badge-red">Suspended</span>'}</td>
      <td class="muted">${formatDate(u.created_at)}</td>
      <td><b>${formatNumber(u.download_count || 0)}</b></td>
      <td class="actions-cell">
        <form class="inline-form" method="post" action="/admin/users/${u.id}/${u.role === 'admin' ? 'demote' : 'promote'}" data-confirm="${u.role === 'admin' ? `Revoke admin access from ${esc(u.username)}?` : `Grant FULL administrator access to ${esc(u.username)}?`}"><button class="btn btn-ghost btn-sm" title="${u.role === 'admin' ? 'Revoke admin' : 'Make admin'}" type="submit">${icon('shield')}</button></form>
        <form class="inline-form" method="post" action="/admin/users/${u.id}/reset-password" data-confirm="Generate a new temporary password for ${esc(u.username)}?"><button class="btn btn-ghost btn-sm" title="Reset password" type="submit">${icon('key')}</button></form>
        <form class="inline-form" method="post" action="/admin/users/${u.id}/${u.is_active ? 'suspend' : 'activate'}" data-confirm="${u.is_active ? `Suspend ${esc(u.username)}?` : `Reactivate ${esc(u.username)}?`}"><button class="btn btn-ghost btn-sm" title="${u.is_active ? 'Suspend' : 'Activate'}" type="submit">${icon('power')}</button></form>
        <form class="inline-form" method="post" action="/admin/users/${u.id}/delete" data-confirm="Permanently delete ${esc(u.username)} and all their data?"><button class="btn btn-danger btn-sm" title="Delete" type="submit">${icon('trash')}</button></form>
      </td>
    </tr>`).join('')}
    </tbody>
  </table>
</div>
${pageLinks(page.page, totalPages, (p) => `/admin/users?q=${encodeURIComponent(q)}&page=${p}`)}`;
}

// ---------------------------------------------------------------- activity
export function adminActivityView(rows, filter) {
  const filters = [['', 'All'], ['user_login', 'Logins'], ['config_uploaded', 'Uploads'], ['config_downloaded', 'Downloads'], ['login_failed', 'Failed logins'], ['unauthorized_admin_access', 'Blocked admin access']];
  return `
<div class="page-head">
  <h1>Activity <span class="grad-text">Log</span></h1>
  <p class="muted">Latest ${rows.length} security and website events.</p>
</div>
<div class="chip-row admin-chips">
  ${filters.map(([v, l]) => `<a class="chip chip-link ${filter === v ? 'chip-active' : ''}" href="/admin/activity${v ? `?filter=${v}` : ''}">${l}</a>`).join('')}
</div>
<div class="card admin-panel">
  ${rows.length ? `<ul class="activity-list">
    ${rows.map((a) => `<li><span class="act-ic">${icon(ACT_ICONS[a.action] || 'activity')}</span><div><b>${esc(ACT_LABELS[a.action] || a.action)}</b> <span class="muted">${esc(a.details || '')}</span><br><span class="muted">${a.username ? `by ${esc(a.username)} · ` : ''}${esc(a.ip_address || '')} · ${formatDate(a.created_at)} ${timeAgo(a.created_at)}</span></div></li>`).join('')}
  </ul>` : '<p class="muted">No activity for this filter.</p>'}
</div>`;
}

// ---------------------------------------------------------------- messages
export function adminMessagesView(rows) {
  return `
<div class="page-head">
  <h1>Contact <span class="grad-text">Messages</span></h1>
  <p class="muted">Messages sent through the public contact form.</p>
</div>
${rows.length ? rows.map((m) => `
<div class="card admin-panel message-card ${m.is_handled ? 'handled' : ''}">
  <div class="message-head">
    <div><b>${esc(m.name)}</b> <span class="muted">&lt;${esc(m.email)}&gt;</span></div>
    <span class="badge badge-gray">${esc(m.subject)}</span>
    <span class="muted">${timeAgo(m.created_at)}</span>
  </div>
  <p>${esc(m.message)}</p>
  <div class="message-actions">
    <a class="btn btn-ghost btn-sm" href="mailto:${esc(m.email)}?subject=Re: ${encodeURIComponent(m.subject)}">${icon('mail')} Reply</a>
    <form class="inline-form" method="post" action="/admin/messages/${m.id}/${m.is_handled ? 'unread' : 'handled'}"><button class="btn btn-ghost btn-sm" type="submit">${icon('check')} ${m.is_handled ? 'Mark unread' : 'Mark handled'}</button></form>
    <form class="inline-form" method="post" action="/admin/messages/${m.id}/delete" data-confirm="Delete this message?"><button class="btn btn-danger btn-sm" type="submit">${icon('trash')} Delete</button></form>
  </div>
</div>`).join('') : emptyState('inbox', 'No messages yet', 'Contact form submissions will appear here.', null)}`;
}
