// BLACK TECH NET - login / register / password reset views.
import { esc } from '../utils.js';
import { icon, logoMark } from './partials.js';

function authShell(title, sub, formHtml, footerHtml) {
  return `
<div class="auth-wrap">
  <div class="auth-visual" aria-hidden="true">
    ${logoMark('auth-logo')}
    <h2>BLACK TECH <span class="grad-text">NET</span></h2>
    <p>Connecting Africa Through Smart VPN Technology.</p>
    <ul class="auth-points">
      <li>${icon('shield-check')} Admin-verified configuration files</li>
      <li>${icon('globe')} All 54 African countries</li>
      <li>${icon('download')} Favourites &amp; download history</li>
    </ul>
  </div>
  <div class="auth-form-area">
    <div class="card form-card auth-card">
      <h1>${title}</h1>
      <p class="muted">${sub}</p>
      ${formHtml}
    </div>
    ${footerHtml}
  </div>
</div>`;
}

export function loginView(next = '') {
  return authShell('Welcome back', 'Log in to your BLACK TECH NET account.', `
    <form method="post" action="/login" class="auth-form">
      <input type="hidden" name="next" value="${esc(next)}">
      <div class="field">
        <label for="li-id">Username or email</label>
        <input class="input" id="li-id" name="identifier" required maxlength="254" autocomplete="username" placeholder="e.g. juma.aye or you@example.com">
      </div>
      <div class="field">
        <label for="li-pw">Password</label>
        <input class="input" id="li-pw" name="password" type="password" required autocomplete="current-password" placeholder="Your password">
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('lock')} Log In</button>
      <div class="auth-links">
        <a href="/forgot-password">Forgot password?</a>
        <a href="/register">Create account</a>
      </div>
    </form>`,
    `<p class="auth-alt">New to BLACK TECH NET? <a href="/register">Register free</a> — you only need an account for favourites and history; downloads work without one.</p>`);
}

export function registerView() {
  return authShell('Create your account', 'Join thousands of users across Africa. Registration never grants upload rights.', `
    <form method="post" action="/register" class="auth-form">
      <div class="field">
        <label for="rg-user">Username</label>
        <input class="input" id="rg-user" name="username" required minlength="3" maxlength="30" pattern="[A-Za-z0-9._\\-]{3,30}" autocomplete="username" placeholder="Letters, numbers, dots, dashes">
      </div>
      <div class="field">
        <label for="rg-email">Email address</label>
        <input class="input" id="rg-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com">
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="rg-pw">Password</label>
          <input class="input" id="rg-pw" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 chars, letters + numbers">
        </div>
        <div class="field">
          <label for="rg-pw2">Confirm password</label>
          <input class="input" id="rg-pw2" name="confirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Repeat password">
        </div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('user')} Register</button>
      <p class="form-hint">${icon('info')} Accounts are for browsing favourites &amp; history only — uploads are restricted to the administrator.</p>
      <div class="auth-links">
        <a href="/login">Already registered? Log in</a>
      </div>
    </form>`,
    `<p class="auth-alt">By registering you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>`);
}

export function forgotView() {
  return authShell('Reset your password', 'Enter your account email and we will create a reset link.', `
    <form method="post" action="/forgot-password" class="auth-form">
      <div class="field">
        <label for="fp-email">Email address</label>
        <input class="input" id="fp-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com">
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('key')} Create Reset Link</button>
      <div class="auth-links"><a href="/login">Back to login</a></div>
    </form>`,
    `<p class="auth-alt">If email delivery isn't configured on this deployment, the reset link is written to the server console for the administrator to hand over securely.</p>`);
}

export function resetView(token) {
  return authShell('Choose a new password', 'Your reset link is valid. Set a new password below.', `
    <form method="post" action="/reset-password" class="auth-form">
      <input type="hidden" name="token" value="${esc(token)}">
      <div class="field">
        <label for="rp-pw">New password</label>
        <input class="input" id="rp-pw" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 chars, letters + numbers">
      </div>
      <div class="field">
        <label for="rp-pw2">Confirm new password</label>
        <input class="input" id="rp-pw2" name="confirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Repeat new password">
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('shield-check')} Save New Password</button>
    </form>`, '');
}

export function adminLoginView() {
  return `
<div class="admin-login-wrap">
  <div class="card form-card admin-login-card">
    ${logoMark('admin-login-logo')}
    <h1>Administrator <span class="grad-text">Access</span></h1>
    <p class="muted">Restricted area. Only accounts with administrator privileges may enter. All attempts are logged.</p>
    <form method="post" action="/admin/login" class="auth-form">
      <div class="field">
        <label for="al-id">Administrator username or email</label>
        <input class="input" id="al-id" name="identifier" required maxlength="254" autocomplete="username" placeholder="admin">
      </div>
      <div class="field">
        <label for="al-pw">Password</label>
        <input class="input" id="al-pw" name="password" type="password" required autocomplete="current-password" placeholder="Administrator password">
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('shield')} Sign In to Dashboard</button>
    </form>
    <p class="admin-login-note">${icon('lock')} Role-based access control · rate-limited · every attempt logged</p>
  </div>
</div>`;
}
