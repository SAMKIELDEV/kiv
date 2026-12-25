/**
 * Cross-site write guard for cookie-authenticated API routes (kiv-r-02).
 *
 * A cross-site form can POST text/plain with the victim's cookies attached.
 * Requiring a JSON content type forces a CORS preflight, and checking Origin /
 * Sec-Fetch-Site rejects the request even if the content type is spoofed.
 * Bearer-only routes (cron, internal metrics) do not use this: they are not
 * cookie-authenticated and are called by external schedulers.
 */
type HeaderReader = { get(name: string): string | null };

export function checkMutatingRequest(
  headers: HeaderReader,
  options: { requireJson?: boolean } = {},
): string | null {
  if (options.requireJson) {
    const contentType = headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "application/json") return "Content-Type must be application/json";
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") return "Cross-site requests are not allowed";

  const origin = headers.get("origin")?.trim();
  if (origin) {
    const host = (headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0]?.trim();
    if (!host) return "Missing Host header";
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return "Invalid Origin header";
    }
    if (originHost !== host) return "Origin does not match Host";
  }
  return null;
}
