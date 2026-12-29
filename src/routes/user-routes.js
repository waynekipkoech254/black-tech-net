// BLACK TECH NET - user dashboard routes: overview, download history,
// favourites, notifications and account settings.
import { get, all, run, logActivity } from '../db.js';
import { requireUser, hashPassword, verifyPassword, destroyAllUserSessions } from '../auth.js';
import { renderPage } from '../views/layout.js';
import {
  dashboardOverview, downloadsHistoryView, favouritesView,
  notificationsView, settingsView
} from '../views/dashboard.js';
import { validUsername, validEmail, validPassword } from '../utils.js';
import { assertSameOrigin } from '../http.js';

export function registerUserRoutes(app) {
  app.get('/dashboard', async (ctx) => {
    const user = requireUser(ctx);
    if (!user) return;
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    const unread = (await get('SELECT COUNT(*) c FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0', user.id)).c;
    const totalDownloads = (await get('SELECT COUNT(*) c FROM downloads WHERE user_id = ?', user.id)).c;
    const totalFavs = (await get('SELECT COUNT(*) c FROM favorites WHERE user_id = ?', user.id)).c;
    const recentDownloads = await all(`
      SELECT d.config_id, d.downloaded_at, c.slug, c.title, co.code AS country_code, co.name AS country_name, co.flag_emoji AS country_emoji
      FROM downloads d
      JOIN configurations c ON c.id = d.config_id
      JOIN countries co ON co.id = c.country_id
      WHERE d.user_id = ? ORDER BY d.downloaded_at DESC LIMIT 5`, user.id);
    const latestConfigs = await all(`
      SELECT c.id, c.slug, c.title, co.code AS country_code, co.name AS country_name, co.flag_emoji AS country_emoji, c.protocol
      FROM configurations c JOIN countries co ON co.id = c.country_id
      WHERE c.published = 1 ORDER BY c.created_at DESC LIMIT 5`);
    ctx.html(renderPage(ctx, {
      title: 'My Dashboard | BLACK TECH NET',
      description: 'Your BLACK TECH NET dashboard.',
      content: dashboardOverview(full, { totalDownloads, totalFavs, recentDownloads, latestConfigs }, unread),
      noIndex: true
    }));
  });

  app.get('/dashboard/downloads', async (ctx) => {
    const user = requireUser(ctx);
    if (!user) return;
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    const unread = (await get('SELECT COUNT(*) c FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0', user.id)).c;
    const rows = await all(`
      SELECT d.config_id, d.downloaded_at, c.slug, c.title, c.protocol, co.code AS country_code, co.name AS country_name, co.flag_emoji AS country_emoji
      FROM downloads d
      JOIN configurations c ON c.id = d.config_id
      JOIN countries co ON co.id = c.country_id
      WHERE d.user_id = ? ORDER BY d.downloaded_at DESC LIMIT 100`, user.id);
    ctx.html(renderPage(ctx, {
      title: 'Download History | BLACK TECH NET',
      description: 'Your download history.',
      content: downloadsHistoryView(full, rows, unread),
      noIndex: true
    }));
  });

  app.get('/dashboard/favourites', async (ctx) => {
    const user = requireUser(ctx);
    if (!user) return;
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    const unread = (await get('SELECT COUNT(*) c FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0', user.id)).c;
    const rows = await all(`
      SELECT c.*, co.code AS country_code, co.name AS country_name, co.flag_emoji AS country_emoji
      FROM favorites f
      JOIN configurations c ON c.id = f.config_id
      JOIN countries co ON co.id = c.country_id
      WHERE f.user_id = ? AND c.published = 1
      ORDER BY f.created_at DESC`, user.id);
    ctx.html(renderPage(ctx, {
      title: 'My Favourites | BLACK TECH NET',
      description: 'Your favourite configurations.',
      content: favouritesView(full, rows, unread),
      noIndex: true
    }));
  });

  app.post('/dashboard/favourites/:id/toggle', async (ctx) => {
    assertSameOrigin(ctx);
    const user = requireUser(ctx);
    if (!user) return;
    const configId = parseInt(ctx.params.id, 10);
    const cfg = await get('SELECT id, title, published FROM configurations WHERE id = ?', configId);
    if (!cfg || !cfg.published) {
      ctx.flash('error', 'That configuration is not available.');
      ctx.redirect(ctx.req.headers.referer ? new URL(ctx.req.headers.referer).pathname : '/configurations');
      return;
    }
    const existing = await get('SELECT 1 FROM favorites WHERE user_id = ? AND config_id = ?', user.id, configId);
    if (existing) {
      await run('DELETE FROM favorites WHERE user_id = ? AND config_id = ?', user.id, configId);
      ctx.flash('info', `Removed “${cfg.title}” from favourites.`);
    } else {
      await run('INSERT INTO favorites (user_id, config_id, created_at) VALUES (?,?,?)', user.id, configId, new Date().toISOString());
      await logActivity(user.id, 'favourite_added', `${user.username} favourited ${cfg.title}`, ctx.ip);
      ctx.flash('success', `Added “${cfg.title}” to favourites.`);
    }
    ctx.redirect(ctx.req.headers.referer ? new URL(ctx.req.headers.referer).pathname : '/dashboard/favourites');
  });

  app.get('/dashboard/notifications', async (ctx) => {
    const user = requireUser(ctx);
    if (!user) return;
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    const unread = (await get('SELECT COUNT(*) c FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0', user.id)).c;
    const rows = await all(`
      SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL
      ORDER BY created_at DESC LIMIT 50`, user.id);
    ctx.html(renderPage(ctx, {
      title: 'Notifications | BLACK TECH NET',
      description: 'Your notifications.',
      content: notificationsView(full, rows, unread),
      noIndex: true
    }));
  });

  app.post('/dashboard/notifications/read', async (ctx) => {
    assertSameOrigin(ctx);
    const user = requireUser(ctx);
    if (!user) return;
    await run('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL', user.id);
    ctx.redirect('/dashboard/notifications');
  });

  app.get('/dashboard/settings', async (ctx) => {
    const user = requireUser(ctx);
    if (!user) return;
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    const unread = (await get('SELECT COUNT(*) c FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0', user.id)).c;
    ctx.html(renderPage(ctx, {
      title: 'Account Settings | BLACK TECH NET',
      description: 'Manage your account.',
      content: settingsView(full, unread),
      noIndex: true
    }));
  });

  app.post('/dashboard/settings', async (ctx) => {
    assertSameOrigin(ctx);
    const user = requireUser(ctx);
    if (!user) return;
    const { fields } = await ctx.body();
    const username = String(fields.username || '').trim();
    const email = String(fields.email || '').trim().toLowerCase();
    if (!validUsername(username)) { ctx.flash('error', 'Invalid username.'); ctx.redirect('/dashboard/settings'); return; }
    if (!validEmail(email)) { ctx.flash('error', 'Invalid email address.'); ctx.redirect('/dashboard/settings'); return; }
    const clash = await get('SELECT id FROM users WHERE (username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE) AND id != ?', username, email, user.id);
    if (clash) { ctx.flash('error', 'Username or email already in use by another account.'); ctx.redirect('/dashboard/settings'); return; }
    await run('UPDATE users SET username = ?, email = ? WHERE id = ?', username, email, user.id);
    await logActivity(user.id, 'user_updated', `${user.username} updated profile info`, ctx.ip);
    ctx.flash('success', 'Profile updated.');
    ctx.redirect('/dashboard/settings');
  });

  app.post('/dashboard/settings/password', async (ctx) => {
    assertSameOrigin(ctx);
    const user = requireUser(ctx);
    if (!user) return;
    const { fields } = await ctx.body();
    const current = String(fields.current || '');
    const password = String(fields.password || '');
    const confirm = String(fields.confirm || '');
    const full = await get('SELECT * FROM users WHERE id = ?', user.id);
    if (!verifyPassword(current, full.password_hash)) {
      ctx.flash('error', 'Your current password is incorrect.');
      ctx.redirect('/dashboard/settings');
      return;
    }
    if (!validPassword(password)) { ctx.flash('error', 'New password must be at least 8 characters with letters and numbers.'); ctx.redirect('/dashboard/settings'); return; }
    if (password !== confirm) { ctx.flash('error', 'New passwords do not match.'); ctx.redirect('/dashboard/settings'); return; }
    await run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), user.id);
    await logActivity(user.id, 'password_changed', `${user.username} changed password`, ctx.ip);
    ctx.flash('success', 'Password changed successfully.');
    ctx.redirect('/dashboard/settings');
  });

  app.post('/dashboard/settings/logout-all', async (ctx) => {
    assertSameOrigin(ctx);
    const user = requireUser(ctx);
    if (!user) return;
    await destroyAllUserSessions(user.id);
    ctx.clearCookie('btn_session');
    ctx.flash('info', 'All sessions have been logged out. Please log in again.');
    ctx.redirect('/login');
  });
}
