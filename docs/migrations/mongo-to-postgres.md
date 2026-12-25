# Mongo to Postgres migration (one-off)

Kiv moved from MongoDB to Postgres (Neon, Drizzle). This script copies the
old Mongo data (`users`, `entries`, `subscriptions` collections) into the
Postgres tables before the first Postgres deploy. It is a one-off: once the
Postgres build is live and verified, delete the script and the `mongodb`
dev dependency.

## Safety rules

- **Dry run is the default.** `pnpm migrate:mongo` reads both databases and
  writes nothing. It prints counts and opaque user IDs only: no notes,
  prompts or email addresses.
- **Writing needs two explicit signals:** the `--apply` flag and
  `CONFIRM_DATABASE_HOST` set to the exact host of `DATABASE_URL`. A typo'd
  flag is refused, not ignored.
- **Collisions stop the apply.** If Postgres already has a row for a Mongo
  key, the apply refuses unless you pass `--skip-conflicts`, which keeps the
  Postgres row and skips the Mongo copy.
- **Duplicates in Mongo:** the newest copy per key wins; older copies are
  reported as dropped. Subscriptions keep only the newest device per user
  (Postgres allows one per user), so older devices must subscribe again from
  Settings.
- **Invalid documents** (missing userId, bad date, mood outside 1-5, broken
  push subscription) are listed in the plan and not migrated.
- After applying, the script re-counts Postgres and fails if the counts do
  not match the plan exactly.
- Secrets live only in `.env.migration.local` (git-ignored). Never commit
  real `MONGODB_URI` / `DATABASE_URL` values, and delete the file afterwards.

## Run it

```bash
# .env.migration.local (create it, never commit it)
# MONGODB_URI=mongodb+srv://...
# DATABASE_URL=postgresql://...

pnpm migrate:mongo            # dry run: read the plan carefully
# resolve any collisions/invalid rows it reports, then:
CONFIRM_DATABASE_HOST=<host from DATABASE_URL> pnpm migrate:mongo -- --apply
pnpm smoke                    # after deploy: sign-in links resolve
```

The planning logic is pure and unit-tested (`scripts/migrate/plan.test.ts`,
`scripts/migrate/args.test.ts`): `pnpm test`. The runner itself must only be
run by the owner against the real databases; it was not run against
production as part of the December 2026 audit completion.
