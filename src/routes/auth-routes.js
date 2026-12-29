// BLACK TECH NET - auth routes: register, login, logout, password reset.
// Security: scrypt hashing, rate limiting, generic error messages,
// role separation (admin login gate), activity logging, CSRF origin checks.
import { get, run, logActivity } from '../db.js';
import { hashPassword, verifyPassword, createSession, destroySession, rateLimitGuard } from '../auth.js';
import { validEmail, validUsername, validPassword } from '../utils.js';
import { renderPage } from '../views/layout.js';
import { loginView, registerView, forgotView, resetView } from '../views/auth-views.js';
import { assertSameOrigin } from '../http.js';
import { config } from '../env.js';
import crypto from 'node:crypto';

export function registerAuthRoutes(app) {
  app.get('/login', (ctx) => {
    if (ctx.user) { ctx.redirect(ctx.user.role === 'admin' ? '/admin' : '/dashboard'); return; }
    ctx.html(renderPage(ctx, {
      title: 'Log In | BLACK TECH NET',
      description: 'Log in to your BLACK TECH NET account to manage favourites and download history.',
      content: loginView(ctx.query.get('next') || ''),
      activeNav: ''
    }));
  });

  app.post('/login', async (ctx) => {
    assertSameOrigin(ctx);
    if (!rateLimitGuard(ctx, 'login', 10, 15 * 60 * 1000)) return;
    const { fields } = await ctx.body();
    const identifier = String(fields.identifier || '').trim().slice(0, 254);
    const password = String(fields.password || '');
    const next = String(fields.next || '');
    const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : null;

    if (!identifier || !password) {
      ctx.flash('error', 'Please enter your credentials.');
      ctx.redirect('/login');
      return;
    }
    const user = await get('SELECT * FROM users WHERE (username = ? OR email = ?) COLLATE NOCASE', identifier, identifier);
    if (!user || !verifyPassword(password, user.password_hash)) {
      await logActivity(user?.id || null, 'login_failed', `Failed login for "${identifier}"`, ctx.ip);
      ctx.flash('error', 'Invalid credentials. Please check your username/email and password.');
      ctx.redirect('/login');
      return;
    }
    if (!user.is_active) {
      await logActivity(user.id, 'login_failed', 'Suspended account login attempt', ctx.ip);
      ctx.flash('error', 'This account has been suspended. Contact support for assistance.');
      ctx.redirect('/login');
      return;
    }
    await createSession(ctx, user.id);
    await run('UPDATE users SET last_login_at = ? WHERE id = ?', new Date().toISOString(), user.id);
    await logActivity(user.id, 'user_login', `${user.username} logged in`, ctx.ip);
    ctx.flash('success', `Welcome back, ${user.username}!`);
    ctx.redirect(safeNext || (user.role === 'admin' ? '/admin' : '/dashboard'));
  });

  app.get('/register', (ctx) => {
    if (ctx.user) { ctx.redirect('/dashboard'); return; }
    ctx.html(renderPage(ctx, {
      title: 'Create Account | BLACK TECH NET',
      description: 'Register a free BLACK TECH NET account for favourites and download history. Downloads work without an account.',
      content: registerView(),
      activeNav: ''
    }));
  });

  app.post('/register', async (ctx) => {
    assertSameOrigin(ctx);
    if (!rateLimitGuard(ctx, 'register', 5, 3600 * 1000)) return;
    const { fields } = await ctx.body();
    const username = String(fields.username || '').trim();
    const email = String(fields.email || '').trim().toLowerCase();
    const password = String(fields.password || '');
    const confirm = String(fields.confirm || '');

    if (!validUsername(username)) {
      ctx.flash('error', 'Username must be 3–30 characters (letters, numbers, dots, dashes or underscores).');
      ctx.redirect('/register'); return;
    }
    if (!validEmail(email)) {
      ctx.flash('error', 'Please enter a valid email address.');
      ctx.redirect('/register'); return;
    }
    if (!validPassword(password)) {
      ctx.flash('error', 'Password must be at least 8 characters and contain letters and numbers.');
      ctx.redirect('/register'); return;
    }
    if (password !== confirm) {
      ctx.flash('error', 'Passwords do not match.');
      ctx.redirect('/register'); return;
    }
    const existing = await get('SELECT id, username, email FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE', username, email);
    if (existing) {
      ctx.flash('error', existing.email === email ? 'That email is already registered.' : 'That username is already taken.');
      ctx.redirect('/register'); return;
    }
    // Registration NEVER grants admin privileges - role is hard-coded to 'user'.
    const info = await run("INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?,?,?,'user',?)",
      username, email, hashPassword(password), new Date().toISOString());
    const id = info.lastInsertRowid;
    await run('INSERT INTO notifications (user_id, title, message, is_read, created_at) VALUES (?,?,?,0,?)',
      id, 'Welcome to BLACK TECH NET', 'Your account is ready. Browse configurations by country and download instantly.', new Date().toISOString());
    await logActivity(id, 'user_registered', `${username} registered an account`, ctx.ip);
    await createSession(ctx, id);
    ctx.flash('success', `Welcome to BLACK TECH NET, ${username}! Your account is ready.`);
    ctx.redirect('/dashboard');
  });

  app.post('/logout', async (ctx) => {
    assertSameOrigin(ctx);
    if (ctx.user) await logActivity(ctx.user.id, 'logout', `${ctx.user.username} logged out`, ctx.ip);
    await destroySession(ctx);
    ctx.flash('info', 'You have been logged out.');
    ctx.redirect('/');
  });

  // ------------------------------------------------------- password reset
  app.get('/forgot-password', (ctx) => {
    if (ctx.user) { ctx.redirect('/dashboard'); return; }
    ctx.html(renderPage(ctx, {
      title: 'Reset Password | BLACK TECH NET',
      description: 'Request a password reset link for your BLACK TECH NET account.',
      content: forgotView(),
      activeNav: ''
    }));
  });

  app.post('/forgot-password', async (ctx) => {
    assertSameOrigin(ctx);
    if (!rateLimitGuard(ctx, 'forgot', 5, 3600 * 1000)) return;
    const { fields } = await ctx.body();
    const email = String(fields.email || '').trim().toLowerCase().slice(0, 254);
    // Always show generic success to prevent account enumeration.
    const user = await get('SELECT * FROM users WHERE email = ? COLLATE NOCASE', email);
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      await run('UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?',
        token, new Date(Date.now() + 3600 * 1000).toISOString(), user.id);
      await logActivity(user.id, 'password_reset', `Reset link generated for ${user.username}`, ctx.ip);
      // Email transport is deployment-specific. The link is logged for the
      // administrator to deliver; wire an SMTP provider here for automation.
      console.log(`[password-reset] Link for ${user.username}: ${config.baseUrl}/reset-password?token=${token}`);
    }
    ctx.flash('success', 'If that email is registered, a reset link has been created. If email delivery is configured, it is on its way.');
    ctx.redirect('/login');
  });

  app.get('/reset-password', async (ctx) => {
    const token = String(ctx.query.get('token') || '');
    const user = token
      ? await get('SELECT * FROM users WHERE reset_token = ? AND reset_token_expires > ?', token, new Date().toISOString())
      : null;
    if (!user) {
      ctx.flash('error', 'This reset link is invalid or has expired. Please request a new one.');
      ctx.redirect('/forgot-password');
      return;
    }
    ctx.html(renderPage(ctx, {
      title: 'Set New Password | BLACK TECH NET',
      description: 'Choose a new password for your BLACK TECH NET account.',
      content: resetView(token),
      activeNav: ''
    }));
  });

  app.post('/reset-password', async (ctx) => {
    assertSameOrigin(ctx);
    if (!rateLimitGuard(ctx, 'forgot', 10, 3600 * 1000)) return;
    const { fields } = await ctx.body();
    const token = String(fields.token || '');
    const password = String(fields.password || '');
    const confirm = String(fields.confirm || '');
    const user = await get('SELECT * FROM users WHERE reset_token = ? AND reset_token_expires > ?', token, new Date().toISOString());
    if (!user) {
      ctx.flash('error', 'This reset link is invalid or has expired.');
      ctx.redirect('/forgot-password');
      return;
    }
    if (!validPassword(password)) {
      ctx.flash('error', 'Password must be at least 8 characters and contain letters and numbers.');
      ctx.redirect(`/reset-password?token=${token}`);
      return;
    }
    if (password !== confirm) {
      ctx.flash('error', 'Passwords do not match.');
      ctx.redirect(`/reset-password?token=${token}`);
      return;
    }
    await run('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
      hashPassword(password), user.id);
    await run('DELETE FROM sessions WHERE user_id = ?', user.id);
    await logActivity(user.id, 'password_reset', `${user.username} completed a password reset`, ctx.ip);
    ctx.flash('success', 'Password updated. You can now log in with your new password.');
    ctx.redirect('/login');
  });
}
