# Deploying Quadro Sites on the Quadro VPS

Quadro Sites (the editor at `sites.quadro-nt.com` and every artist site at
`<slug>.quadro-nt.com`) runs in Docker on the Elástika VPS (161.132.39.102), next
to the shop (Apache + PHP + MariaDB), StoreFront and the other apps in
containers. It replaced the earlier Vercel + Supabase plan: data is in its own
Postgres and uploaded images are on the VPS disk.

## What runs

| Container | Image | Memory cap | Exposure |
|---|---|---|---|
| `quadro-sites-web-1` | `quadro-sites:<git sha>` (Next.js 16 standalone, Node 24 Alpine, ~330 MB) | 384 MB | `127.0.0.1:3600`, published through Apache |
| `quadro-sites-postgres-1` | `postgres:16` (the image StoreFront and the CRM already use, so no extra disk) | 256 MB | none: internal Docker network only |

- Compose project `quadro-sites`, in `/opt/quadro-sites` on the VPS.
- Two named volumes, kept by `docker compose down` (only `down -v` or
  `docker volume rm` deletes them):
  - **`quadro-sites_pgdata`**: Postgres data (accounts, sites, works, newsletter).
  - **`quadro-sites_uploads`**: uploaded images, mounted at `/data/uploads`
    (`UPLOADS_DIR`) and served by the app at `/uploads/<slug>/<file>` with a
    one-year immutable cache (file names are unique per upload).
- Schema migrations (`lib/db/migrations.ts`) run on their own when the web
  container starts (`instrumentation.ts`); if one fails, the app does not start.
- Both containers restart on their own (`unless-stopped`); logs are capped at
  3 files of 10 MB per container.
- Measured idle: web ~65 MB, Postgres ~70 MB.

Ports already taken on the VPS (Dec 2026): 3100 CRM, 3200 mockup-studio,
3300 social-media-manager, 3400 quadro-os, 3500 StoreFront, 3306 MariaDB.
Quadro Sites uses 3600 (check it is still free before the first deploy).

## Public URLs

```
browser ─https─▶ Cloudflare (proxied) ─https─▶ Apache :443 ─http─▶ 127.0.0.1:3600 (quadro-sites-web-1)
```

- `sites.quadro-nt.com`: landing, sign-up, login, studio and editor
  (`www` and `app` are treated the same by `middleware.ts`).
- `<slug>.quadro-nt.com`: an artist's public site; `middleware.ts` rewrites it
  to `/sites/<slug>`, so Apache must keep the original Host (`ProxyPreserveHost On`).
- **DNS (Cloudflare, account that owns quadro-nt.com):** `A sites → 161.132.39.102`
  and `A * → 161.132.39.102`, both proxied. Explicit records (crm, os, mockups,
  social, storefront, heritage, arte, links, ftp, ssh, www…) keep winning over
  the wildcard; those names are reserved slugs (`lib/auth/reserved-slugs.ts`)
  so no artist can claim them.
- **Apache:** two vhosts, both proxying to 127.0.0.1:3600 with
  `ProxyPreserveHost On` and `X-Forwarded-Proto https`, using the Cloudflare
  Origin CA certificate for `*.quadro-nt.com` (`/etc/ssl/quadro/mockups.crt`):
  - `quadro-sites.conf`: `ServerName sites.quadro-nt.com`.
  - `zz-quadro-sites-wildcard.conf`: `ServerAlias *.quadro-nt.com`. Apache picks
    the first vhost that matches a name, in load order, so this file must load
    after every other `*.quadro-nt.com` vhost (hence `zz-`), or it would take
    their traffic.
  - Always `apache2ctl configtest`, then `systemctl reload apache2` (never
    restart), and check every existing subdomain before and after: the same
    Apache serves the shop and the other apps.

## Files on the VPS

```
/opt/quadro-sites/          (root, 750)
├── docker-compose.yml      copy of the one in this repo
└── .env                    (600) secrets and settings, generated on the server
```

| Variable | Purpose |
|---|---|
| `IMAGE` | Image to run, e.g. `quadro-sites:5562eb6` (the git sha it was built from) |
| `WEB_PORT` | Host port on 127.0.0.1 (3600) |
| `POSTGRES_PASSWORD` | Postgres password; compose builds `DATABASE_URL` from it |
| `SESSION_SECRET` | Signs the session cookies (`openssl rand -hex 32`). Changing it logs everyone out |
| `APP_BASE_URL` | `https://sites.quadro-nt.com`, used in email links and redirects |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_EHLO_NAME`, `MAIL_FROM` | Outgoing email through the Google Workspace relay: `smtp-relay.gmail.com`, `587`, `quadro-nt.com`, `tech@quadro-nt.com`. No login: the relay authorises the VPS IP, like the server's msmtp |
| `QUADRO_COMMERCIAL_SSO_SECRET` | HS256 secret shared with the shop for the login handoff (same one StoreFront uses) |
| `QUADRO_HUB_URL` | Issuer the handoff token must carry (default `https://quadro-nt.com`) |
| `QUADRO_SSO_AUDIENCE` | Audience the handoff token must carry (default `sites`) |

Build-time settings (`NEXT_PUBLIC_*`, inlined into the bundle, so changing them
takes a new image): `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`,
`NEXT_PUBLIC_AI_ENABLED` (`false`: the AI assistant is hidden),
`NEXT_PUBLIC_MEDIA_HOST`. Pass them as `--build-arg` when building.

Never commit or paste the values.

## Accounts and login

- Email and password, stored in Postgres (scrypt). Sign-up sends a confirmation
  link (24 h); login is refused until the email is confirmed.
- "¿Olvidaste tu contraseña?" (`/recuperar`) emails a reset link (1 h, single
  use). Resetting ends every open session.
- Login from the shop (Quadro Hub): the shop sends the user to
  `https://sites.quadro-nt.com/sso#sso_token=<JWT>`, a JWT signed like the one it
  sends StoreFront but with `aud` = `sites`. The shop side of this handoff does
  not exist yet (it has one for StoreFront: `api/sso/storefront_handoff.php`).
- Google login is not offered for now.

## Deploy a new version

The image is built where the code is and copied to the VPS; nothing is pushed to
a registry.

```bash
# 1. On a machine with the repo, at the commit to deploy
SHA=$(git rev-parse --short HEAD)
docker build -t quadro-sites:$SHA \
  --build-arg NEXT_PUBLIC_BASE_URL=https://sites.quadro-nt.com \
  --build-arg NEXT_PUBLIC_WHATSAPP_NUMBER=<number> .
docker save quadro-sites:$SHA | gzip -1 | ssh <vps> 'docker load'

# 2. On the VPS
cd /opt/quadro-sites
sed -i "s/^IMAGE=.*/IMAGE=quadro-sites:$SHA/" .env    # note the previous tag for rollback
docker compose up -d --no-build --pull never
docker compose ps                                      # web must reach (healthy)
docker compose logs web | tail                         # "[db] applied migrations" on schema changes
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: sites.quadro-nt.com' http://127.0.0.1:3600/
```

### Roll back

Set `IMAGE=` back to the previous tag and run
`docker compose up -d --no-build --pull never`. A migration is not undone by a
rollback: an older image must still work with the newer schema (migrations only
add, never rename or drop, while that matters).

## Operate

```bash
cd /opt/quadro-sites
docker compose ps
docker compose logs -f web
docker compose restart web
docker stats --no-stream quadro-sites-web-1 quadro-sites-postgres-1
docker compose exec postgres psql -U quadro_sites quadro_sites   # SQL shell
```

## Back up and restore

There is no automatic backup yet (pending: where to store it off the VPS).

```bash
cd /opt/quadro-sites
# Database
docker compose exec -T postgres pg_dump -U quadro_sites -Fc quadro_sites > quadro-sites-$(date +%F).dump
# Images
docker run --rm -v quadro-sites_uploads:/data:ro -v "$PWD":/backup alpine \
  tar czf /backup/quadro-sites-uploads-$(date +%F).tgz -C /data .
```

Restore (overwrites what is there):

```bash
docker compose exec -T postgres pg_restore -U quadro_sites -d quadro_sites --clean --if-exists < quadro-sites-YYYY-MM-DD.dump
docker run --rm -v quadro-sites_uploads:/data -v "$PWD":/backup alpine \
  tar xzf /backup/quadro-sites-uploads-YYYY-MM-DD.tgz -C /data
```

## Local development and tests

- `npm run dev` uses the file backend (`data/`), no database needed.
- `npm test` runs the Postgres stores on pg-mem. To run them against a real
  Postgres: `TEST_DATABASE_URL=postgres://… npx jest lib/db lib/auth` (it drops
  the `public` schema on every test: use a throwaway database).
- The whole stack locally: `docker compose up` with a `.env` like the one above
  (`APP_BASE_URL=http://localhost:3600`).
