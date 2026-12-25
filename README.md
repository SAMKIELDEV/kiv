# Kiv

Daily check-in and micro-journaling. Sign-in is via SAMKIEL ID
(accounts.samkiel.tech); data lives in Postgres (Neon) through Drizzle.
Kiv is made by SAMKIEL Technologies Limited, RC 9540139.

## Develop

```bash
pnpm install
cp .env.example .env.local   # fill in values; never commit real ones
pnpm dev
```

Leave `NEXT_PUBLIC_AUTH_URL` and `NEXT_PUBLIC_SAMKIEL_ACCOUNTS_URL` unset in
production: the defaults are https://id.samkiel.tech and
https://accounts.samkiel.tech. The retired account.samkiel.tech host is
refused in code (`lib/config/urls.ts`) and falls back to the current hosts,
with a warning in the build log.

## Check

```bash
pnpm test        # vitest: URL guards, request guard, local dates, migration plan
pnpm typecheck   # app + scripts
pnpm lint
pnpm build
pnpm smoke       # post-deploy: /app redirect + /login links resolve (read-only)
pnpm smoke https://preview.example.vercel.app
```

## Auth SDK version

`@samkiel/authsdk` is pinned at `^1.6.2`, the latest published version this
branch was verified against. The 1.9.0 release (shared refresh lock,
AdminClient 401 retry) is **not published yet**; do not bump the dependency
until it is on npm, then bump to `^1.9.0`, reinstall, and re-run the checks
above. Deploy order: SAMKIELID, publish authsdk, then Kiv. Until then Kiv
carries its own 401 retry and draft autosave on the check-in form.

## Data migration

One-off Mongo to Postgres copy: see `docs/migrations/mongo-to-postgres.md`.
Dry run by default; applying needs `--apply` plus `CONFIRM_DATABASE_HOST`.
