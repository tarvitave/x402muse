# Deploying x402muse

x402muse.com runs on the Hetzner server **x402demos** (Falkenstein). It used to run on a
DigitalOcean droplet; that is retired, and GitHub Actions no longer deploys anything.

## Layout on the server

`/srv/apps/x402muse/`

| Path | What it is |
|---|---|
| `src/` | This repository (the deployed copy) |
| `compose.yml` | Runs the image as `muse-app`, listening on 127.0.0.1:3010 |
| `app.env` | Secrets and settings (root-only). Set values with `./set-secret.sh NAME` |
| `data/` | SQLite database (`prod.db`) |
| `images/`, `thumbnails/` | Painting images, served from `/images` and `/thumbnails` |
| `admin-login.txt` | Admin login (root-only) |

Caddy serves the site from `/etc/caddy/sites/x402muse.com.caddy` and proxies to port 3010.

## Deploy a change

1. Back up: copy `data/` to `/srv/backups/` and tag the running image
   (`docker tag muse-app:latest muse-app:before-<change>`).
2. Update `src/` to the commit you want (`git fetch && git checkout <commit>`).
3. `docker compose build && docker compose up -d`
4. Check `docker compose logs app` and the site.

To roll back, tag the saved image as `muse-app:latest` again and run `docker compose up -d`.

## Paintings, schools and the daily five

Paintings come from the Art Institute of Chicago API (its best-known public-domain
paintings). Logged in as admin, `POST /api/admin/seed` downloads them into `images/` and
`thumbnails/`, writes four hints each, and retires older paintings (kept for old scores).
`POST /api/admin/seed-schools` does the same for the school crests. Both are safe to rerun.
The container runs as uid 1001, so `images/` and `thumbnails/` must be writable by it.

The daily five is picked from active paintings on the first visit of each UTC day and
then stored in the `DailySet` table, so it never changes during the day. Only daily
rounds score; practice (`/painters`, `/school`) never does and leaves today's five out.

## Settings

`SESSION_SECRET` (32+ characters) is required: it signs admin and player sessions.
Leave `TREASURY_WALLET_ADDRESS` empty to run with free hints (demo mode).
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is baked in at build time, so rebuild after changing it.

For the SES webhook (`/api/ses-webhook`), set `SES_SNS_TOPIC_ARN` to the SNS topic so
only that topic's signed messages are accepted.

## Weekly payout

`.github/workflows/weekly-payout.yml` calls `POST /api/payout` with `CRON_SECRET`.
GitHub's `CRON_SECRET` must match the one in `app.env`. Payouts need
`TREASURY_PRIVATE_KEY`, and only pay the previous week: missed weeks are not paid
automatically.
