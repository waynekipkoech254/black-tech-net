// BLACK TECH NET - user dashboard: overview, download history,
// favourites, notifications and account settings.
import { esc, formatNumber, formatDate, timeAgo } from '../utils.js';
import { icon, configCard, emptyState, flagImg } from './partials.js';

const TABS = (active) => `
<nav class="dash-tabs" aria-label="Dashboard navigation">
  <a href="/dashboard" class="${active === 'overview' ? 'active' : ''}">${icon('activity')} Overview</a>
  <a href="/dashboard/downloads" class="${active === 'downloads' ? 'active' : ''}">${icon('download')} Download History</a>
  <a href="/dashboard/favourites" class="${active === 'favourites' ? 'active' : ''}">${icon('heart')} Favourites</a>
  <a href="/dashboard/notifications" class="${active === 'notifications' ? 'active' : ''}">${icon('bell')} Notifications</a>
  <a href="/dashboard/settings" class="${active === 'settings' ? 'active' : ''}">${icon('settings')} Settings</a>
</nav>`;

function dashShell(user, active, content, unread = 0) {
  const initials = user.username.slice(0, 2).toUpperCase();
  return `
<div class="container dash">
  <div class="dash-header">
    <span class="avatar" aria-hidden="true">${esc(initials)}</span>
    <div>
      <h1>Welcome back, <span class="grad-text">${esc(user.username)}</span></h1>
      <p class="muted">Member account · ${esc(user.email)}</p>
    </div>
    <div class="dash-header-side">
      ${unread ? `<a class="btn btn-ghost btn-sm" href="/dashboard/notifications">${icon('bell')} ${unread} new</a>` : ''}
      <a class="btn btn-primary btn-sm" href="/configurations">${icon('search')} Find Configs</a>
    </div>
  </div>
  ${TABS(active)}
  <div class="dash-body">${content}</div>
</div>`;
}

export function dashboardOverview(user, data, unread) {
  const { totalDownloads, totalFavs, recentDownloads, latestConfigs } = data;
  const content = `
  <div class="stat-grid">
    <div class="card stat-card">${icon('download')}<div><b class="stat-value">${formatNumber(totalDownloads)}</b><span class="stat-label">Downloads</span></div></div>
    <div class="card stat-card">${icon('heart')}<div><b class="stat-value">${formatNumber(totalFavs)}</b><span class="stat-label">Favourites</span></div></div>
    <div class="card stat-card">${icon('clock')}<div><b class="stat-value">${formatDate(user.created_at)}</b><span class="stat-label">Member since</span></div></div>
  </div>
  <div class="dash-cols">
    <div class="card dash-panel">
      <h2>${icon('clock')} Recent downloads</h2>
      ${recentDownloads.length ? `
      <ul class="dash-list">
        ${recentDownloads.map((d) => `
        <li>
          ${flagImg(d)}
          <div class="dash-list-body"><a href="/configurations/${esc(d.slug)}"><b>${esc(d.title)}</b></a><span class="muted">${esc(d.country_name)} · ${timeAgo(d.downloaded_at)}</span></div>
          <a class="btn btn-ghost btn-sm" href="/download/${d.config_id}">${icon('download')}</a>
        </li>`).join('')}
      </ul>` : `<p class="muted">No downloads yet — <a href="/configurations">browse configurations</a> to get started.</p>`}
    </div>
    <div class="card dash-panel">
      <h2>${icon('bolt')} Fresh on BLACK TECH NET</h2>
      <ul class="dash-list">
        ${latestConfigs.map((c) => `
        <li>
          ${flagImg(c)}
          <div class="dash-list-body"><a href="/configurations/${esc(c.slug)}"><b>${esc(c.title)}</b></a><span class="muted">${esc(c.country_name)} · ${esc(c.protocol)}</span></div>
          <a class="btn btn-ghost btn-sm" href="/download/${c.id}">${icon('download')}</a>
        </li>`).join('')}
      </ul>
    </div>
  </div>`;
  return dashShell(user, 'overview', content, unread);
}

export function downloadsHistoryView(user, rows, unread) {
  const content = rows.length ? `
  <div class="card table-wrap">
    <table class="table">
      <thead><tr><th>Configuration</th><th>Country</th><th>Protocol</th><th>Downloaded</th><th></th></tr></thead>
      <tbody>
        ${rows.map((d) => `<tr>
          <td><a href="/configurations/${esc(d.slug)}">${esc(d.title)}</a></td>
          <td>${flagImg(d, 'flag-img flag-sm')} ${esc(d.country_name)}</td>
          <td><span class="badge badge-mini">${esc(d.protocol)}</span></td>
          <td class="muted">${formatDate(d.downloaded_at)} · ${timeAgo(d.downloaded_at)}</td>
          <td><a class="btn btn-ghost btn-sm" href="/download/${d.config_id}">${icon('download')} Again</a></td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>` : emptyState('download', 'No downloads yet', 'Your download history will appear here after your first download.', '/configurations', 'Browse configurations');
  return dashShell(user, 'downloads', content, unread);
}

export function favouritesView(user, rows, unread) {
  const content = rows.length
    ? `<div class="cards-grid">${rows.map((c) => configCard(c, {
        favButton: `<form method="post" action="/dashboard/favourites/${c.id}/toggle" class="inline-form"><button class="btn btn-ghost btn-icon fav-active" title="Remove from favourites" aria-label="Remove from favourites">${icon('heart')}</button></form>`
      })).join('')}</div>`
    : emptyState('heart', 'No favourites yet', 'Tap “Add to Favourites” on any configuration to keep it here for quick access.', '/configurations', 'Browse configurations');
  return dashShell(user, 'favourites', content, unread);
}

export function notificationsView(user, rows, unread) {
  const content = `
  <div class="dash-panel-head">
    <h2>${icon('bell')} Notifications</h2>
    ${rows.length ? `<form method="post" action="/dashboard/notifications/read"><button class="btn btn-ghost btn-sm" type="submit">${icon('check')} Mark all read</button></form>` : ''}
  </div>
  ${rows.length ? `
  <ul class="notif-list">
    ${rows.map((n) => `
    <li class="card notif ${n.is_read ? '' : 'unread'}">
      ${icon(n.is_read ? 'mail' : 'bell')}
      <div><b>${esc(n.title)}</b><p class="muted">${esc(n.message)}</p><span class="notif-time muted">${timeAgo(n.created_at)}</span></div>
    </li>`).join('')}
  </ul>` : emptyState('bell', 'No notifications', 'Announcements and account updates will appear here.', '/configurations', 'Browse configurations')}`;
  return dashShell(user, 'notifications', content, unread);
}

export function settingsView(user, unread) {
  const content = `
  <div class="dash-cols">
    <div class="card dash-panel">
      <h2>${icon('user')} Account information</h2>
      <form method="post" action="/dashboard/settings">
        <div class="field"><label for="st-user">Username</label><input class="input" id="st-user" name="username" value="${esc(user.username)}" required minlength="3" maxlength="30" pattern="[A-Za-z0-9._\\-]{3,30}"></div>
        <div class="field"><label for="st-email">Email address</label><input class="input" id="st-email" name="email" type="email" value="${esc(user.email)}" required maxlength="254"></div>
        <button class="btn btn-primary" type="submit">${icon('check')} Save Changes</button>
      </form>
    </div>
    <div class="card dash-panel">
      <h2>${icon('key')} Change password</h2>
      <form method="post" action="/dashboard/settings/password">
        <div class="field"><label for="pw-old">Current password</label><input class="input" id="pw-old" name="current" type="password" required autocomplete="current-password"></div>
        <div class="field"><label for="pw-new">New password</label><input class="input" id="pw-new" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 chars, letters + numbers"></div>
        <div class="field"><label for="pw-new2">Confirm new password</label><input class="input" id="pw-new2" name="confirm" type="password" required minlength="8" autocomplete="new-password"></div>
        <button class="btn btn-primary" type="submit">${icon('shield-check')} Update Password</button>
      </form>
      <hr class="soft">
      <h3>${icon('logout')} Sessions</h3>
      <p class="muted">Logged in on another device? Force every session to log out.</p>
      <form method="post" action="/dashboard/settings/logout-all"><button class="btn btn-danger" type="submit">${icon('power')} Log Out Everywhere</button></form>
    </div>
  </div>`;
  return dashShell(user, 'settings', content, unread);
}
