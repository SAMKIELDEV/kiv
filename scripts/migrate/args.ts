/**
 * Argument parsing for the Mongo-to-Postgres migration runner.
 * Dry run is the default; writing requires the explicit --apply flag, and
 * unknown flags are refused so a typo can never turn into a write.
 */
export interface MigrationArgs {
  apply: boolean;
  skipConflicts: boolean;
  help: boolean;
}

export function parseMigrationArgs(argv: string[]): MigrationArgs {
  const known = new Set(["--apply", "--skip-conflicts", "--help", "-h"]);
  const unknown = argv.filter((a) => !known.has(a));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown argument(s): ${unknown.join(", ")}. Allowed: --apply, --skip-conflicts, --help. Nothing was run.`
    );
  }
  const help = argv.includes("--help") || argv.includes("-h");
  const apply = argv.includes("--apply");
  const skipConflicts = argv.includes("--skip-conflicts");
  if (skipConflicts && !apply) {
    throw new Error("--skip-conflicts only makes sense with --apply. Nothing was run.");
  }
  return { apply, skipConflicts, help };
}

export const MIGRATION_USAGE = `Usage:
  pnpm migrate:mongo                  Dry run: read both databases, write nothing.
  CONFIRM_DATABASE_HOST=<host> pnpm migrate:mongo -- --apply
                                      Write to Postgres (host must match DATABASE_URL).
  ... --apply --skip-conflicts        Keep existing Postgres rows on collisions.

Reads MONGODB_URI and DATABASE_URL from .env.migration.local (never commit it).
See docs/migrations/mongo-to-postgres.md.`;
