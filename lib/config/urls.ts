/**
 * One place for the SAMKIEL service URLs Kiv links to.
 *
 * NEXT_PUBLIC_* values are inlined at build time, so a stale value in Vercel
 * ships to every visitor. The live outage in December 2026 was exactly that:
 * sign-in pointed at account.samkiel.tech, which no longer resolves. The
 * resolvers below refuse retired or malformed values and fall back to the
 * current hosts instead of shipping a dead link.
 */

export const DEFAULT_ACCOUNTS_URL = "https://accounts.samkiel.tech";
export const DEFAULT_AUTH_URL = "https://id.samkiel.tech";
export const DEFAULT_APP_URL = "https://kiv.samkiel.tech";

/** Hosts that used to serve SAMKIEL ID pages and must never be linked again. */
export const RETIRED_HOSTS: ReadonlySet<string> = new Set(["account.samkiel.tech"]);

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/**
 * Returns the origin of `raw` when it is a usable service URL, otherwise
 * `fallback`. Usable means: parses as a URL, uses https (http only for
 * localhost) and is not a retired host. Paths and trailing slashes are
 * dropped because callers append their own paths.
 */
export function resolveServiceOrigin(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  if (!value) return fallback;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fallback;
  }

  if (RETIRED_HOSTS.has(url.hostname)) return fallback;
  if (url.protocol === "https:") return url.origin;
  if (url.protocol === "http:" && isLocalHost(url.hostname)) return url.origin;
  return fallback;
}

/** Explains why a configured value was not used, or returns null when it was. */
export function describeRejectedServiceUrl(raw: string | undefined, fallback: string): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const resolved = resolveServiceOrigin(value, fallback);
  let configuredOrigin: string | null = null;
  try {
    configuredOrigin = new URL(value).origin;
  } catch {
    return `"${value}" is not a valid URL; using ${fallback}`;
  }
  if (resolved === configuredOrigin) return null;
  return `"${value}" is retired or not https; using ${fallback}`;
}

export const ACCOUNTS_URL = resolveServiceOrigin(
  process.env.NEXT_PUBLIC_SAMKIEL_ACCOUNTS_URL,
  DEFAULT_ACCOUNTS_URL,
);

export type LoginReason = "session_expired";

function withRedirect(base: string, path: string, returnTo: string): URL {
  const url = new URL(path, base);
  url.searchParams.set("redirect", returnTo);
  return url;
}

/**
 * The SAMKIEL ID sign-in page, returning to `returnTo` (an absolute Kiv URL)
 * afterwards. `reason` tells the Accounts app why the user was sent there.
 */
export function accountsLoginUrl(
  returnTo: string,
  reason?: LoginReason,
  accountsUrl: string = ACCOUNTS_URL,
): string {
  const url = withRedirect(accountsUrl, "/login", returnTo);
  if (reason) url.searchParams.set("error", reason);
  return url.toString();
}

/** The SAMKIEL ID sign-up page, returning to `returnTo` afterwards. */
export function accountsRegisterUrl(returnTo: string, accountsUrl: string = ACCOUNTS_URL): string {
  return withRedirect(accountsUrl, "/register", returnTo).toString();
}

/**
 * The absolute URL to come back to after signing in: the same Kiv origin and
 * the page that was asked for, as long as it is inside /app. Anything else
 * returns to /app.
 */
export function appReturnUrl(origin: string, pathAndSearch: string): string {
  const fallback = new URL("/app", origin).toString();
  let target: URL;
  try {
    target = new URL(pathAndSearch, origin);
  } catch {
    return fallback;
  }
  if (target.origin !== new URL(origin).origin) return fallback;
  if (target.pathname !== "/app" && !target.pathname.startsWith("/app/")) return fallback;
  return target.toString();
}
