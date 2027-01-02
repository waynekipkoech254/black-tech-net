# BLACK TECH NET

**Connecting Africa Through Smart VPN Technology.**

A complete, production-ready platform for distributing VPN configuration files
for all **54 African countries** — built on a strict **administrator-controlled**
model: only the administrator can upload, edit or delete configuration files.
Users browse, search and download.

**Live deployment:** https://black-tech-net.vercel.app
**Repository:** https://github.com/waynekipkoech254/black-tech-net

| | |
|---|---|
| Stack | Node.js ≥ 22.5 · SQLite (`node:sqlite`) — core has **zero npm dependencies** |
| Auth | scrypt password hashing · DB-backed sessions · role-based access control |
| Storage | Vercel: Turso (hosted SQLite) + Vercel Blob · Self-hosted: SQLite + disk |
| Frontend | Server-rendered pages · animated splash screen · glassmorphism dark theme · responsive |

---

## Table of contents
1. [Quick start](#quick-start)
2. [First steps (administrator)](#first-steps-administrator)
3. [Configuration](#configuration)
4. [Deployment](#deployment)
   - [Docker (recommended)]#docker-recommended)
   - [VPS with systemd + Nginx + HTTPS](#vps-with-systemd--nginx--https)
   - [PaaS (Render / Railway / Fly)](#paas-render--railway--fly)
5. [Administrator workflow](#administrator-workflow)
6. [Security implementation](#security-implementation)
7. [Project structure](#project-structure)
8. [Database schema](#database-schema)
9. [Testing](#testing)
10. [Production checklist](#production-checklist)

---

## Quick start

```bash
# Requires Node.js 22.5 or newer - no npm install needed!
node server.js
```

Open **http://localhost:3000** — the database, administrator account and
(optional) demo content are created automatically on first boot.

To preview with realistic sample data instead of an empty site:

```bash
SEED_DEMO=true node server.js
```

## First steps (administrator)

On first boot the platform creates an administrator account:

| | Default |
|---|---|
| URL | `/admin/login` |
| Username | `admin` |
| Email | `admin@blacktechnet.africa` |
| Password | `Admin@BTN2026` (or the `ADMIN_PASSWORD` env var) |

**⚠️ Change this password immediately** — log in, then use *Admin → Users →
your account → reset password*, or set `ADMIN_PASSWORD` before first boot.

Demo accounts (only when `SEED_DEMO=true`): `demo_user` / `Demo@BTN2026`.
Delete them from *Admin → Users* before going public.

## Configuration

All settings are optional environment variables (a `.env` file in the project
root is loaded automatically — see `.env.example`):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `BASE_URL` | `http://localhost:3000` | Public URL — used for canonical links, sitemap, Open Graph |
| `DATA_DIR` | `data` | Database + uploads directory (**back this up**) |
| `SEED_DEMO` | `true` | `false` on production to skip demo content |
| `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | see above | Created once on first boot |
| `TRUST_PROXY` | `false` | `true` when behind Nginx/Cloudflare (reads `X-Forwarded-For`) |
| `SECURE_COOKIES` | auto | `true` to force `Secure` cookies (auto when `BASE_URL` is https) |

## Deployment

BLACK TECH NET ships with **two deployment modes** (identical features):

| Mode | Database | Uploaded files | Best for |
|---|---|---|---|
| **Self-hosted** (`node server.js` / Docker) | SQLite file on disk | Disk (`data/uploads`) | VPS, home server, any long-running host |
| **Vercel serverless** (`api/index.js`) | Turso (hosted SQLite) | Vercel Blob object storage | Zero-ops, free tier, custom domain |

Both modes share the exact same SQL schema, queries, admin dashboard and
security model — only the storage drivers differ.

### Vercel (serverless)

Serverless platforms don't persist local files between invocations, so the
Vercel deployment persists everything in **Vercel Blob** by default:

- **Database** (`src/blob-db.js`) — the SQLite file is stored *encrypted*
  (AES-256-GCM, key derived from `BLOB_READ_WRITE_TOKEN`) as
  `system/blacktech.db.enc`, with a generation counter
  (`system/db-gen-*.json`) so concurrent instances reload instead of
  overwriting newer data. Writes are flushed before the response completes,
  so accounts, sessions, uploads and history survive instance recycling.
  Check `GET /healthz` — it reports `"database": "blob"` when active.
- **Uploaded files** — administrator configuration files and thumbnails in
  Blob (`configs/…`, `thumbs/…`). Free tier: 1 GB (thousands of configs).

**Already deployed** at https://black-tech-net.vercel.app with the Blob
database active — no extra setup needed beyond the Blob store and
`BLOB_READ_WRITE_TOKEN`.

**Optional upgrade — Turso** (hosted SQLite, better for high write volume):

1. Create a free database at [turso.tech](https://turso.tech):
   ```bash
   turso db create blacktechnet
   turso db show blacktechnet --url    # libsql://…url
   turso db tokens create blacktechnet # auth token
   ```
2. In the Vercel project → Settings → Environment Variables, add:
   - `TURSO_DATABASE_URL` = the `libsql://…` URL
   - `TURSO_AUTH_TOKEN` = the token
3. Redeploy. The app detects Turso automatically (it takes priority over
   the Blob database), creates all tables and seeds (54 countries, admin
   account, demo content) on first boot.

Without either Turso or Blob the site still works, but the database lives
in the function's `/tmp` (ephemeral per instance) — fine for previews only.

**Fresh deployment steps:**

1. **Create the database** (one-time, free):
   ```bash
   curl -sL https://get.tur.so/install.sh | bash   # or: brew install turso
   turso auth signup
   turso db create blacktechnet
   turso db show blacktechnet --url                 # -> libsql://blacktechnet-<you>.turso.io
   turso db tokens create blacktechnet              # -> auth token
   ```
2. **Import this repository** into Vercel (Dashboard → Add New → Project →
   import the GitHub repo). Vercel auto-detects: static assets from `public/`,
   the serverless function at `api/index.js` (rewrites configured in `vercel.json`).
3. **Create a Blob store**: Vercel Dashboard → Storage → Create Database →
   Blob → attach it to the project (this sets `BLOB_READ_WRITE_TOKEN`).
4. **Set environment variables** (Project → Settings → Environment Variables):

   | Variable | Value |
   |---|---|
   | `TURSO_DATABASE_URL` | `libsql://blacktechnet-<you>.turso.io` |
   | `TURSO_AUTH_TOKEN` | token from step 1 |
   | `BLOB_READ_WRITE_TOKEN` | set automatically by step 3 |
   | `BASE_URL` | `https://<your-project>.vercel.app` (or custom domain) |
   | `ADMIN_PASSWORD` | a strong administrator password (first boot only) |
   | `SEED_DEMO` | `true` for a live preview, `false` for empty production |
   | `SECURE_COOKIES` | `true` |
   | `TRUST_PROXY` | `true` |

5. **Deploy** — push to the main branch or press Deploy. On first boot the
   function creates all tables, seeds the 54 countries, the administrator
   account and (optionally) the demo content. Uploads and downloads work
   exactly as locally: files are stored in Vercel Blob and streamed through
   the app function with integrity checks and download counters intact.

> Note on rate limiting: the in-memory limiter is per serverless instance on
> Vercel (still effective against bursts). For strictly global limits, add a
> Redis/Upstash-based limiter.

### Docker (self-hosted)

```bash
# 1. Edit docker-compose.yml: set BASE_URL, ADMIN_PASSWORD, SEED_DEMO=false
# 2. Launch:
docker compose up -d
```

The database and every uploaded file live in the `btn-data` volume and survive
container restarts and upgrades. Put your favourite TLS proxy (Caddy, Traefik,
Nginx) in front, or use a managed load balancer.

### VPS with systemd + Nginx + HTTPS

**1. Install Node.js ≥ 22.5** and copy the project to `/opt/blacktechnet`.

**2. Create `/etc/systemd/system/blacktechnet.service`:**

```ini
[Unit]
Description=BLACK TECH NET
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/blacktechnet
Environment=PORT=3000
Environment=BASE_URL=https://your-domain.com
Environment=SEED_DEMO=false
Environment=TRUST_PROXY=true
Environment=SECURE_COOKIES=true
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data:www-data /opt/blacktechnet
sudo systemctl enable --now blacktechnet
```

**3. Nginx reverse proxy** (`/etc/nginx/sites-available/blacktechnet`):

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**4. Free TLS certificate:** `sudo certbot --nginx -d your-domain.com`

### PaaS (Render / Railway / Fly)

1. Create a service from this repository — **Node environment, start command `node server.js`**.
2. Add a **persistent disk** mounted at `/app/data` and set `DATA_DIR=/app/data`.
3. Set env vars: `BASE_URL=https://your-app.onrender.com`, `SEED_DEMO=false`, `ADMIN_PASSWORD=…`.

> Zero dependencies means **no build step** — deploys are a pure file copy.

## Administrator workflow

The complete upload → download pipeline (all steps verified by automated tests):

1. Administrator signs in at **`/admin/login`**.
2. Opens **Upload Configuration** in the dashboard.
3. Selects the **African country** (flag chosen automatically).
4. Selects the **VPN protocol** (OpenVPN, WireGuard, V2Ray, SSH, HTTP Injector, Clash…).
5. Enters title, description and compatibility info.
6. Attaches the configuration file — validated: extension whitelist
   (`.ovpn .conf .json .txt .yaml .yml .ini .xml .ehi`), 5 MB limit,
   magic-byte scan, binary-content heuristics, optional ClamAV scan.
7. Clicks **Upload & Save** (optionally “Publish immediately” / “Feature”).
8. The configuration appears instantly on the public website + all users get a notification.
9. Users find it via country pages, search or filters.
10. One click **Download** — the exact original file with a SHA-256
    integrity check and an accurate download counter.

## Security implementation

- **Only administrators can upload.** Enforced on the backend for every admin
  route and API — users always receive `403`. Registration hard-codes role
  `user`; there is no user-facing upload UI or API.
- **Password hashing** — scrypt (N=16384) with per-user salt, constant-time compare.
- **Sessions** — opaque 256-bit tokens, SHA-256-hashed at rest, HTTP-only
  `SameSite=Lax` cookies, 7-day rolling expiry, “log out everywhere”.
- **Rate limiting** — login 10/15 min, admin login 10/15 min, registration
  5/h, downloads 40/h, contact 5/h, API 120/min (per IP, sliding window).
- **Upload validation** — extension whitelist, size caps, executable
  magic-byte rejection (PE/ELF/ZIP/…), binary-ratio heuristics, optional
  ClamAV (`clamscan`) pass, random unguessable storage filenames.
- **Integrity** — every file is SHA-256 checksummed at upload and re-verified
  on **every** download; mismatches are blocked and logged.
- **CSRF** — cross-origin POSTs rejected (Origin check) on top of SameSite cookies.
- **XSS** — all output escaped; strict CSP (`script-src 'self'`), `nosniff`,
  `X-Frame-Options: DENY`, no inline scripts anywhere.
- **Path traversal** — downloads served only by database ID through validated paths.
- **Account enumeration** — generic login/reset errors.
- **Audit trail** — every login, failed login, blocked admin access attempt,
  upload, edit, publication, deletion and download is logged with IP.

## Project structure

```
black-tech-net/
├── server.js                 # self-hosted entry point
├── api/index.js              # Vercel serverless entry point
├── vercel.json               # Vercel routing (static + function rewrites)
├── package.json              # core is zero-dependency; 2 optional serverless drivers
├── Dockerfile / docker-compose.yml
├── .env.example
├── src/
│   ├── env.js                # configuration
│   ├── db.js                 # async dual-mode DB (SQLite / Turso) + schema + seeding
│   ├── storage.js            # dual-mode file storage (disk / Vercel Blob)
│   ├── http.js               # zero-dep HTTP framework (routing, cookies, gzip, static)
│   ├── multipart.js           # binary-safe multipart parser
│   ├── auth.js               # sessions, RBAC guards, rate limiting
│   ├── app.js                # shared app factory (used by both entry points)
│   ├── passwords.js          # scrypt hashing
│   ├── security.js           # upload validation + malware scanning (heuristics + ClamAV)
│   ├── countries.js          # all 54 African countries
│   ├── utils.js              # formatting / escaping helpers
│   ├── views/                # server-rendered HTML (layout + splash, home, countries,
│   │                         #   configs, auth, dashboard, admin, static pages)
│   └── routes/               # public, auth, user, admin, download routes
├── public/
│   ├── css/style.css         # premium dark glassmorphism theme
│   ├── js/main.js, admin.js  # splash screen, canvas, progressive enhancement
│   ├── img/                  # logo, favicon, icons, OG banner
│   ├── images/               # logo.jpg (full brand logo, also the share image) + emblem mark
│   └── flags/                # 54 country flag SVGs (CC0)
├── scripts/
│   ├── e2e-test.mjs          # end-to-end test suite
│   ├── make-logo-assets.py   # builds logo.jpg / logo-mark.jpg / favicons from the brand image
│   ├── make-social-preview.py
│   └── make-og-banner.py
└── data/                     # created at runtime (self-hosted): blacktech.db + uploads/
```

## Database schema

| Table | Purpose |
|---|---|
| `users` | accounts — `role` is `user` or `admin` |
| `administrators` | admin assignment audit trail |
| `countries` | 54 African countries (code, name, region, emoji) |
| `configurations` | VPN files — country FK, protocol, checksum, size, published/featured flags |
| `downloads` | download records (per file, per user, with IP + user agent) |
| `favorites` | saved configurations per user |
| `notifications` | user notifications + admin broadcasts |
| `activity_logs` | full audit trail |
| `sessions` | hashed session tokens |
| `contact_messages` | contact form inbox |

Every configuration record is linked to its country via foreign key with
`ON DELETE CASCADE` cleanup for dependent records.

## Testing

```bash
node scripts/e2e-test.mjs
```

Boots a fresh instance and runs **96 assertions** covering: all public pages,
all 54 countries, search/filters/pagination, splash screen markup, Open Graph
metadata, social preview image delivery, registration, login, RBAC (users
and anonymous blocked from admin APIs), admin login, valid upload, malicious
upload rejection (executable + bad extension), downloads (exact bytes,
counter, history), favourites, publish/unpublish/edit/delete lifecycle,
CSRF blocking, rate limiting, password reset, and security headers.

## Premium UI features

- **Animated splash screen** — full-screen intro with the BLACK TECH NET logo,
  particle network canvas, glowing progress indicator and staged entrance
  animations. Shown for a minimum of 3 seconds on first visit and refresh,
  then smoothly transitions to the site. Never delays internal navigation.
  SEO-safe: it is a lightweight overlay — the real content is always in the
  DOM for crawlers, and a `<noscript>` fallback removes it without JavaScript.
- **Social media previews** — a branded 1200×630 JPEG (`/images/black-tech-net-social-preview.jpg`)
  plus complete Open Graph and Twitter Card metadata on every public page,
  including unique titles/descriptions for country and configuration pages.
  The image is public, crawler-accessible and long-cached.

## Production checklist

- [ ] Change the administrator password (first login)
- [ ] Delete the demo user & demo configurations (`SEED_DEMO=false` on fresh deploy)
- [ ] Set `BASE_URL` to your public https URL
- [ ] Set `TRUST_PROXY=true` and `SECURE_COOKIES=true` behind a proxy
- [ ] Terminate TLS (Let's Encrypt / Caddy / load balancer)
- [ ] Back up the `DATA_DIR` directory (database + files)
- [ ] Optional: install ClamAV for full antivirus scanning of uploads

---

© 2026 BLACK TECH NET — Connecting Africa Through Smart VPN Technology.
Country flags: [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags) (public domain).
