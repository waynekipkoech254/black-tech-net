// BLACK TECH NET - administrator routes: dashboard, upload workflow,
// configuration management (edit / replace / publish / feature / delete),
// user management, activity log and contact messages.
// Every route is backend-guarded by requireAdmin — never frontend-only.
import { get, all, run, logActivity } from '../db.js';
import { requireAdmin, hashPassword, verifyPassword, createSession, rateLimitGuard } from '../auth.js';
import { renderAdmin, adminOverviewView, adminUploadView, adminConfigsView, adminEditView, adminUsersView, adminActivityView, adminMessagesView } from '../views/admin.js';
import { adminLoginView } from '../views/auth-views.js';
import { renderPage } from '../views/layout.js';
import { config } from '../env.js';
import { COUNTRY_BY_CODE, COUNTRIES } from '../countries.js';
import { clampInt, likeEscape, slugify, randomHex } from '../utils.js';
import { validateConfigUpload, validateImageUpload, malwareScanBuffer } from '../security.js';
import { assertSameOrigin, HttpError } from '../http.js';
import { saveFile, readFile, deleteFile } from '../storage.js';

const CFG_SELECT = `
  SELECT c.*, co.code AS country_code, co.name AS country_name
  FROM configurations c JOIN countries co ON co.id = c.country_id`;

const countryList = () => COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name));

export function registerAdminRoutes(app) {
  // ------------------------------------------------------------ admin login
  app.get('/admin/login', (ctx) => {
    if (ctx.user?.role === 'admin') { ctx.redirect('/admin'); return; }
    ctx.html(renderPage(ctx, {
      title: 'Administrator Login | BLACK TECH NET',
      description: 'Restricted administrator access.',
      content: adminLoginView(),
      activeNav: '',
      noIndex: true
    }));
  });

  app.post('/admin/login', async (ctx) => {
    assertSameOrigin(ctx);
    if (!rateLimitGuard(ctx, 'admin-login', 10, 15 * 60 * 1000)) return;
    const { fields } = await ctx.body();
    const identifier = String(fields.identifier || '').trim().slice(0, 254);
    const password = String(fields.password || '');
    const user = identifier
      ? await get('SELECT * FROM users WHERE (username = ? OR email = ?) COLLATE NOCASE', identifier, identifier)
      : null;
    if (!user || !verifyPassword(password, user.password_hash)) {
      await logActivity(user?.id || null, 'login_failed', `Failed admin login for "${identifier}"`, ctx.ip);
      ctx.flash('error', 'Invalid administrator credentials.');
      ctx.redirect('/admin/login');
      return;
    }
    if (user.role !== 'admin') {
      await logActivity(user.id, 'unauthorized_admin_access', `Non-admin "${user.username}" attempted admin login`, ctx.ip);
      ctx.flash('error', 'This account does not have administrator privileges.');
      ctx.redirect('/admin/login');
      return;
    }
    if (!user.is_active) {
      ctx.flash('error', 'This administrator account has been suspended.');
      ctx.redirect('/admin/login');
      return;
    }
    await createSession(ctx, user.id);
    await run('UPDATE users SET last_login_at = ? WHERE id = ?', new Date().toISOString(), user.id);
    await logActivity(user.id, 'admin_login', `Administrator "${user.username}" signed in`, ctx.ip);
    ctx.flash('success', `Welcome back, ${user.username}.`);
    ctx.redirect('/admin');
  });

  // ---------------------------------------------------------- admin guard
  const adminGuard = async (ctx) => (await requireAdmin(ctx)) !== null;

  // ------------------------------------------------------------- overview
  app.get('/admin', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const d = {
      totalUsers: (await get("SELECT COUNT(*) c FROM users WHERE role='user'")).c,
      totalConfigs: (await get('SELECT COUNT(*) c FROM configurations')).c,
      publishedConfigs: (await get('SELECT COUNT(*) c FROM configurations WHERE published=1')).c,
      totalDownloads: (await get('SELECT COALESCE(SUM(download_count),0) s FROM configurations')).s,
      activeCountries: (await get('SELECT COUNT(DISTINCT country_id) c FROM configurations WHERE published=1')).c,
      featured: (await get('SELECT COUNT(*) c FROM configurations WHERE featured=1 AND published=1')).c,
      byCountry: await all(`
        SELECT co.name, COUNT(c.id) AS count FROM countries co
        JOIN configurations c ON c.country_id = co.id AND c.published = 1
        GROUP BY co.id ORDER BY count DESC LIMIT 10`),
      topConfigs: await all('SELECT id, title, download_count FROM configurations WHERE published=1 ORDER BY download_count DESC LIMIT 5'),
      recentActivity: await all(`
        SELECT a.*, u.username FROM activity_logs a
        LEFT JOIN users u ON u.id = a.user_id
        ORDER BY a.id DESC LIMIT 10`)
    };
    ctx.html(renderAdmin(ctx, { title: 'Overview', active: 'overview', content: adminOverviewView(d) }));
  });

  // --------------------------------------------------------------- upload
  app.get('/admin/upload', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    ctx.html(renderAdmin(ctx, { title: 'Upload Configuration', active: 'upload', content: adminUploadView() }));
  });

  app.post('/admin/configurations', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    assertSameOrigin(ctx);
    const { fields, files } = await ctx.body(10 * 1024 * 1024);

    const title = String(fields.title || '').trim().slice(0, 120);
    const countryCode = String(fields.country || '').toLowerCase();
    const protocol = String(fields.protocol || '').trim().slice(0, 30);
    const description = String(fields.description || '').trim().slice(0, 2000);
    const compatibility = String(fields.compatibility || '').trim().slice(0, 200);
    const published = fields.published === '1';
    const featured = fields.featured === '1';

    const back = () => { ctx.redirect('/admin/upload'); };
    if (title.length < 5) { ctx.flash('error', 'Title must be at least 5 characters.'); return back(); }
    if (!COUNTRY_BY_CODE[countryCode]) { ctx.flash('error', 'Please select a valid African country.'); return back(); }
    if (!protocol) { ctx.flash('error', 'Please select a VPN protocol.'); return back(); }
    if (description.length < 10) { ctx.flash('error', 'Description must be at least 10 characters.'); return back(); }
    if (!compatibility) { ctx.flash('error', 'Please provide compatibility information.'); return back(); }

    const file = files.find((f) => f.field === 'file');
    const check = validateConfigUpload(file);
    if (!check.ok) { ctx.flash('error', `Upload rejected: ${check.reason}`); return back(); }

    // Persist via the storage layer (local disk or Vercel Blob), then scan.
    const ref = `configs/${Date.now().toString(36)}-${randomHex(12)}${check.ext}`;
    await saveFile(ref, file.data);
    const readBack = await readFile(ref);
    const scan = readBack ? malwareScanBuffer(readBack) : { ok: false, engine: 'storage' };
    if (!scan.ok) {
      await deleteFile(ref);
      await logActivity(ctx.user.id, 'config_uploaded', `MALWARE BLOCKED: "${file.filename}" (${scan.engine})`, ctx.ip);
      ctx.flash('error', 'Upload rejected: malware scan failed. The file has been quarantined and removed.');
      return back();
    }

    // Optional thumbnail
    let thumbRef = null;
    const thumb = files.find((f) => f.field === 'thumbnail');
    if (thumb) {
      const tcheck = validateImageUpload(thumb);
      if (!tcheck.ok) {
        await deleteFile(ref);
        ctx.flash('error', `Thumbnail rejected: ${tcheck.reason}`);
        return back();
      }
      thumbRef = await saveFile(`thumbs/thumb-${Date.now().toString(36)}-${randomHex(8)}${tcheck.ext}`, thumb.data);
    }

    const countryId = (await get('SELECT id FROM countries WHERE code = ?', countryCode)).id;
    let slug = `${slugify(title)}-${randomHex(3)}`;
    while (await get('SELECT 1 FROM configurations WHERE slug = ?', slug)) slug = `${slugify(title)}-${randomHex(4)}`;

    await run(`
      INSERT INTO configurations
        (slug, title, country_id, protocol, file_format, original_filename, stored_filename,
         file_size, mime_type, checksum, description, compatibility, thumbnail,
         published, featured, download_count, uploaded_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      slug, title, countryId, protocol, check.ext.slice(1).toUpperCase(), file.filename, ref,
      check.size, 'application/octet-stream', check.checksum, description, compatibility, thumbRef,
      published ? 1 : 0, featured ? 1 : 0, 0, ctx.user.id, new Date().toISOString(), new Date().toISOString());

    await logActivity(ctx.user.id, 'config_uploaded', `${ctx.user.username} uploaded "${title}" (${protocol}, ${countryCode})`, ctx.ip);
    if (published) {
      await run('INSERT INTO notifications (user_id, title, message, is_read, created_at) SELECT id, ?, ?, 0, ? FROM users WHERE role = \'user\'',
        `New ${protocol} config: ${countryCode.toUpperCase()}`,
        `“${title}” was just published for ${COUNTRY_BY_CODE[countryCode].name}. Download it now.`,
        new Date().toISOString());
    }
    ctx.flash('success', published
      ? `“${title}” uploaded and published — it is now live on the website.`
      : `“${title}” uploaded as a draft. Publish it when ready.`);
    ctx.redirect('/admin/configurations');
  });

  // ----------------------------------------------------- manage configs
  app.get('/admin/configurations', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const q = (ctx.query.get('q') || '').trim().slice(0, 80);
    const country = (ctx.query.get('country') || '').toLowerCase().slice(0, 2);
    const page = clampInt(ctx.query.get('page'), 1, 500, 1);
    const perPage = 15;
    const where = ['1=1'];
    const params = [];
    if (q) {
      const like = `%${likeEscape(q)}%`;
      where.push(`(c.title LIKE ? ESCAPE '\\' OR co.name LIKE ? ESCAPE '\\' OR c.protocol LIKE ? ESCAPE '\\')`);
      params.push(like, like, like);
    }
    if (country && COUNTRY_BY_CODE[country]) { where.push('co.code = ?'); params.push(country); }
    const whereSql = where.join(' AND ');
    const total = (await get(`SELECT COUNT(*) c FROM configurations c JOIN countries co ON co.id=c.country_id WHERE ${whereSql}`, ...params)).c;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const rows = await all(`${CFG_SELECT} WHERE ${whereSql} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
      ...params, perPage, (page - 1) * perPage);
    ctx.html(renderAdmin(ctx, {
      title: 'Manage Configurations',
      active: 'configs',
      content: adminConfigsView({ rows, total, q, country, page: Math.min(page, totalPages), totalPages, countries: countryList() })
    }));
  });

  // ------------------------------------------------------ upload edit page
  app.get('/admin/configurations/:id/edit', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const cfg = await get(`${CFG_SELECT} WHERE c.id = ?`, parseInt(ctx.params.id, 10));
    if (!cfg) throw new HttpError(404, 'Configuration not found');
    ctx.html(renderAdmin(ctx, {
      title: `Edit: ${cfg.title}`,
      active: 'configs',
      content: adminEditView(cfg, countryList())
    }));
  });

  app.post('/admin/configurations/:id', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    assertSameOrigin(ctx);
    const id = parseInt(ctx.params.id, 10);
    const cfg = await get('SELECT * FROM configurations WHERE id = ?', id);
    if (!cfg) throw new HttpError(404, 'Configuration not found');
    const { fields } = await ctx.body();
    const title = String(fields.title || '').trim().slice(0, 120);
    const countryCode = String(fields.country || '').toLowerCase();
    const protocol = String(fields.protocol || '').trim().slice(0, 30);
    const description = String(fields.description || '').trim().slice(0, 2000);
    const compatibility = String(fields.compatibility || '').trim().slice(0, 200);
    const published = fields.published === '1';
    const featured = fields.featured === '1';
    if (title.length < 5 || !COUNTRY_BY_CODE[countryCode] || !protocol || description.length < 10 || !compatibility) {
      ctx.flash('error', 'Please fill in all required fields correctly.');
      ctx.redirect(`/admin/configurations/${id}/edit`);
      return;
    }
    const countryId = (await get('SELECT id FROM countries WHERE code = ?', countryCode)).id;
    await run(`UPDATE configurations SET title=?, country_id=?, protocol=?, description=?, compatibility=?,
                published=?, featured=?, updated_at=? WHERE id=?`,
      title, countryId, protocol, description, compatibility, published ? 1 : 0, featured ? 1 : 0, new Date().toISOString(), id);
    await logActivity(ctx.user.id, 'config_updated', `${ctx.user.username} updated "${title}"`, ctx.ip);
    ctx.flash('success', `“${title}” updated.`);
    ctx.redirect('/admin/configurations');
  });

  // --------------------------------------------------- publish / feature
  for (const [action, field, value] of [
    ['publish', 'published', 1],
    ['unpublish', 'published', 0],
    ['feature', 'featured', 1],
    ['unfeature', 'featured', 0]
  ]) {
    app.post(`/admin/configurations/:id/${action}`, async (ctx) => {
      if (!(await adminGuard(ctx))) return;
      assertSameOrigin(ctx);
      const id = parseInt(ctx.params.id, 10);
      const cfg = await get('SELECT * FROM configurations WHERE id = ?', id);
      if (!cfg) throw new HttpError(404, 'Configuration not found');
      await run(`UPDATE configurations SET ${field} = ?, updated_at = ? WHERE id = ?`,
        value, new Date().toISOString(), id);
      await logActivity(ctx.user.id, `config_${action}ed`, `${ctx.user.username} ${action}d "${cfg.title}"`, ctx.ip);
      // Broadcast when a configuration becomes published
      if (action === 'publish') {
        const co = await get('SELECT name FROM countries WHERE id = ?', cfg.country_id);
        await run(`INSERT INTO notifications (user_id, title, message, is_read, created_at)
                    SELECT id, ?, ?, 0, ? FROM users WHERE role = 'user'`,
          `New ${cfg.protocol} config available`, `“${cfg.title}” was just published for ${co?.name || 'a new country'}.`, new Date().toISOString());
      }
      ctx.flash('success', `"${cfg.title}" ${field === 'published' ? (value ? 'published' : 'unpublished') : (value ? 'featured' : 'removed from featured')}.`);
      ctx.redirect(ctx.req.headers.referer ? new URL(ctx.req.headers.referer).pathname : '/admin/configurations');
    });
  }

  // ------------------------------------------------------- replace file
  app.post('/admin/configurations/:id/file', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    assertSameOrigin(ctx);
    const id = parseInt(ctx.params.id, 10);
    const cfg = await get('SELECT * FROM configurations WHERE id = ?', id);
    if (!cfg) throw new HttpError(404, 'Configuration not found');
    const { files } = await ctx.body(10 * 1024 * 1024);
    const file = files.find((f) => f.field === 'file');
    const check = validateConfigUpload(file);
    if (!check.ok) { ctx.flash('error', `Upload rejected: ${check.reason}`); ctx.redirect(`/admin/configurations/${id}/edit`); return; }
    const ref = `configs/${Date.now().toString(36)}-${randomHex(12)}${check.ext}`;
    await saveFile(ref, file.data);
    const readBack = await readFile(ref);
    const scan = readBack ? malwareScanBuffer(readBack) : { ok: false, engine: 'storage' };
    if (!scan.ok) {
      await deleteFile(ref);
      await logActivity(ctx.user.id, 'file_replaced', `MALWARE BLOCKED on replace: "${file.filename}"`, ctx.ip);
      ctx.flash('error', 'Replacement rejected by malware scan.');
      ctx.redirect(`/admin/configurations/${id}/edit`);
      return;
    }
    // Remove old file, keep thumbnail
    await deleteFile(cfg.stored_filename);
    await run(`UPDATE configurations SET stored_filename=?, original_filename=?, file_size=?, file_format=?,
                checksum=?, updated_at=? WHERE id=?`,
      ref, file.filename, check.size, check.ext.slice(1).toUpperCase(), check.checksum, new Date().toISOString(), id);
    await logActivity(ctx.user.id, 'file_replaced', `${ctx.user.username} replaced file for "${cfg.title}"`, ctx.ip);
    ctx.flash('success', `File replaced for “${cfg.title}”. Checksum updated.`);
    ctx.redirect(`/admin/configurations/${id}/edit`);
  });

  // --------------------------------------------------------- delete config
  app.post('/admin/configurations/:id/delete', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    assertSameOrigin(ctx);
    const id = parseInt(ctx.params.id, 10);
    const cfg = await get('SELECT * FROM configurations WHERE id = ?', id);
    if (!cfg) throw new HttpError(404, 'Configuration not found');
    await deleteFile(cfg.stored_filename);
    if (cfg.thumbnail) await deleteFile(cfg.thumbnail);
    await run('DELETE FROM configurations WHERE id = ?', id); // cascades to downloads/favourites
    await logActivity(ctx.user.id, 'config_deleted', `${ctx.user.username} deleted "${cfg.title}"`, ctx.ip);
    ctx.flash('success', `“${cfg.title}” deleted. Its download link is no longer accessible.`);
    ctx.redirect('/admin/configurations');
  });

  // --------------------------------------------------------------- users
  app.get('/admin/users', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const q = (ctx.query.get('q') || '').trim().slice(0, 80);
    const page = clampInt(ctx.query.get('page'), 1, 500, 1);
    const perPage = 15;
    const where = q ? 'WHERE (username LIKE ? ESCAPE \'\\\' OR email LIKE ? ESCAPE \'\\\')' : '';
    const params = q ? [`%${likeEscape(q)}%`, `%${likeEscape(q)}%`] : [];
    const total = (await get(`SELECT COUNT(*) c FROM users ${where}`, ...params)).c;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const rows = await all(`
      SELECT u.*, (SELECT COUNT(*) FROM downloads d WHERE d.user_id = u.id) AS download_count
      FROM users u ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      ...params, perPage, (page - 1) * perPage);
    ctx.html(renderAdmin(ctx, {
      title: 'Users',
      active: 'users',
      content: adminUsersView(rows, { page: Math.min(page, totalPages), totalPages, total }, totalPages, q)
    }));
  });

  const userAction = (post, fn) => {
    app.post(post, async (ctx) => {
      if (!(await adminGuard(ctx))) return;
      assertSameOrigin(ctx);
      const id = parseInt(ctx.params.id, 10);
      const target = await get('SELECT * FROM users WHERE id = ?', id);
      if (!target) throw new HttpError(404, 'User not found');
      await fn(target, ctx);
      ctx.redirect('/admin/users');
    });
  };

  userAction('/admin/users/:id/promote', async (target, ctx) => {
    if (target.id === ctx.user.id) { ctx.flash('error', 'You already have administrator access.'); return; }
    await run("UPDATE users SET role = 'admin' WHERE id = ?", target.id);
    await run('INSERT INTO administrators (user_id, permissions, assigned_at, assigned_by) VALUES (?,?,?,?)',
      target.id, 'all', new Date().toISOString(), ctx.user.id);
    await logActivity(ctx.user.id, 'user_promoted', `${ctx.user.username} promoted ${target.username} to admin`, ctx.ip);
    ctx.flash('success', `${target.username} promoted to administrator.`);
  });

  userAction('/admin/users/:id/demote', async (target, ctx) => {
    if (target.id === ctx.user.id) { ctx.flash('error', 'You cannot demote your own account while logged in.'); return; }
    const adminCount = (await get("SELECT COUNT(*) c FROM users WHERE role='admin' AND is_active=1")).c;
    if (adminCount <= 1) { ctx.flash('error', 'Cannot demote the last active administrator.'); return; }
    await run("UPDATE users SET role = 'user' WHERE id = ?", target.id);
    await run('DELETE FROM administrators WHERE user_id = ?', target.id);
    await run('DELETE FROM sessions WHERE user_id = ?', target.id);
    await logActivity(ctx.user.id, 'user_demoted', `${ctx.user.username} demoted ${target.username} to user`, ctx.ip);
    ctx.flash('success', `${target.username} is now a standard user.`);
  });

  userAction('/admin/users/:id/suspend', async (target, ctx) => {
    if (target.id === ctx.user.id) { ctx.flash('error', 'You cannot suspend your own account.'); return; }
    await run('UPDATE users SET is_active = 0 WHERE id = ?', target.id);
    await run('DELETE FROM sessions WHERE user_id = ?', target.id);
    await logActivity(ctx.user.id, 'user_suspended', `${ctx.user.username} suspended ${target.username}`, ctx.ip);
    ctx.flash('success', `${target.username} suspended. Their sessions were revoked.`);
  });

  userAction('/admin/users/:id/activate', async (target, ctx) => {
    await run('UPDATE users SET is_active = 1 WHERE id = ?', target.id);
    await logActivity(ctx.user.id, 'user_suspended', `${ctx.user.username} reactivated ${target.username}`, ctx.ip);
    ctx.flash('success', `${target.username} reactivated.`);
  });

  userAction('/admin/users/:id/reset-password', async (target, ctx) => {
    const temp = `BTN-${randomHex(4)}-${randomHex(3)}`;
    await run('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
      hashPassword(temp), target.id);
    await run('DELETE FROM sessions WHERE user_id = ?', target.id);
    await logActivity(ctx.user.id, 'password_reset', `${ctx.user.username} reset ${target.username}'s password`, ctx.ip);
    ctx.flash('success', `Temporary password for ${target.username}: ${temp} — share it securely and ask them to change it.`);
  });

  userAction('/admin/users/:id/delete', async (target, ctx) => {
    if (target.id === ctx.user.id) { ctx.flash('error', 'You cannot delete your own account.'); return; }
    if (target.role === 'admin') {
      const adminCount = (await get("SELECT COUNT(*) c FROM users WHERE role='admin'")).c;
      if (adminCount <= 1) { ctx.flash('error', 'Cannot delete the last administrator account.'); return; }
    }
    await run('DELETE FROM users WHERE id = ?', target.id);
    await logActivity(ctx.user.id, 'user_deleted', `${ctx.user.username} deleted account ${target.username}`, ctx.ip);
    ctx.flash('success', `Account ${target.username} and all associated data deleted.`);
  });

  // ------------------------------------------------------------ broadcast
  app.post('/admin/broadcast', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    assertSameOrigin(ctx);
    const { fields } = await ctx.body();
    const title = String(fields.title || '').trim().slice(0, 100);
    const message = String(fields.message || '').trim().slice(0, 400);
    if (!title || !message) {
      ctx.flash('error', 'Broadcast needs a title and message.');
      ctx.redirect('/admin');
      return;
    }
    await run(`INSERT INTO notifications (user_id, title, message, is_read, created_at)
                     SELECT id, ?, ?, 0, ? FROM users WHERE role = 'user'`,
      title, message, new Date().toISOString());
    await logActivity(ctx.user.id, 'broadcast', `${ctx.user.username} broadcast "${title}"`, ctx.ip);
    ctx.flash('success', 'Notification sent to all users.');
    ctx.redirect('/admin');
  });

  // ------------------------------------------------------------- activity
  app.get('/admin/activity', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const filter = String(ctx.query.get('filter') || '');
    const rows = filter
      ? await all(`SELECT a.*, u.username FROM activity_logs a LEFT JOIN users u ON u.id=a.user_id
                    WHERE a.action = ? ORDER BY a.id DESC LIMIT 200`, filter)
      : await all(`SELECT a.*, u.username FROM activity_logs a LEFT JOIN users u ON u.id=a.user_id
                    ORDER BY a.id DESC LIMIT 200`);
    ctx.html(renderAdmin(ctx, { title: 'Activity Log', active: 'activity', content: adminActivityView(rows, filter) }));
  });

  // ------------------------------------------------------------- messages
  app.get('/admin/messages', async (ctx) => {
    if (!(await adminGuard(ctx))) return;
    const rows = await all('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200');
    ctx.html(renderAdmin(ctx, { title: 'Contact Messages', active: 'messages', content: adminMessagesView(rows) }));
  });

  const msgAction = (post, fn) => {
    app.post(post, async (ctx) => {
      if (!(await adminGuard(ctx))) return;
      assertSameOrigin(ctx);
      const id = parseInt(ctx.params.id, 10);
      const msg = await get('SELECT * FROM contact_messages WHERE id = ?', id);
      if (!msg) throw new HttpError(404, 'Message not found');
      await fn(id);
      ctx.redirect('/admin/messages');
    });
  };
  msgAction('/admin/messages/:id/handled', (id) => run('UPDATE contact_messages SET is_handled = 1 WHERE id = ?', id));
  msgAction('/admin/messages/:id/unread', (id) => run('UPDATE contact_messages SET is_handled = 0 WHERE id = ?', id));
  msgAction('/admin/messages/:id/delete', (id) => run('DELETE FROM contact_messages WHERE id = ?', id));
}
