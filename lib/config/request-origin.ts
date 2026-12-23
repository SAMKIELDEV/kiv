import { DEFAULT_APP_URL, resolveServiceOrigin } from "./urls";

type HeaderReader = { get(name: string): string | null };

/**
 * The public origin of the current request: NEXT_PUBLIC_APP_URL when set,
 * otherwise the forwarded host and protocol, otherwise production. Never
 * localhost by accident, which the old fallback did in production.
 */
export function originFromHeaders(
  headers: HeaderReader,
  configured: string | undefined = process.env.NEXT_PUBLIC_APP_URL,
): string {
  if (configured?.trim()) return resolveServiceOrigin(configured, DEFAULT_APP_URL);

  const host = (headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0]?.trim();
  if (!host) return DEFAULT_APP_URL;

  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const forwardedProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : isLocal ? "http" : "https";

  return resolveServiceOrigin(`${proto}://${host}`, DEFAULT_APP_URL);
}
