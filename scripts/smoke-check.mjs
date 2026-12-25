#!/usr/bin/env node
/**
 * Post-deploy smoke check for Kiv's sign-in links.
 *
 *   pnpm smoke                          # checks https://kiv.samkiel.tech
 *   pnpm smoke https://preview.vercel.app
 *
 * Read-only: it sends two GET requests and a few DNS lookups. It fails when
 * /app does not redirect signed-out visitors to SAMKIEL ID, or when any
 * sign-in or sign-up link on /login points at a host that does not resolve
 * or is retired (account.samkiel.tech took Kiv's sign-in down in Dec 2026).
 */
import { lookup } from "node:dns/promises";

const RETIRED_HOSTS = new Set(["account.samkiel.tech"]);
const base = new URL(process.argv[2] ?? "https://kiv.samkiel.tech");

const problems = [];

async function checkHost(url, label) {
  const { hostname } = new URL(url);
  if (RETIRED_HOSTS.has(hostname)) {
    problems.push(`${label} points at the retired host ${hostname}`);
    return;
  }
  try {
    await lookup(hostname);
    console.log(`ok   ${label}: ${hostname} resolves`);
  } catch {
    problems.push(`${label}: ${hostname} does not resolve`);
  }
}

async function checkAppRedirect() {
  const res = await fetch(new URL("/app/settings", base), { redirect: "manual" });
  const location = res.headers.get("location");
  if (res.status < 300 || res.status >= 400 || !location) {
    problems.push(`/app/settings returned ${res.status} without a redirect for a signed-out visitor`);
    return;
  }
  const target = new URL(location, base);
  if (target.pathname !== "/login" || !target.searchParams.get("redirect")) {
    problems.push(`/app/settings redirected to ${target.origin}${target.pathname}, not a sign-in page`);
  }
  await checkHost(target.href, "/app redirect");
}

async function checkLoginLinks() {
  const res = await fetch(new URL("/login", base));
  if (!res.ok) {
    problems.push(`/login returned ${res.status}`);
    return;
  }
  const html = await res.text();
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1].replaceAll("&amp;", "&"))
    .filter((href) => /\/(login|register)\?redirect=/.test(href));
  if (hrefs.length === 0) {
    problems.push("/login has no sign-in or sign-up link in its HTML");
    return;
  }
  for (const href of new Set(hrefs)) {
    await checkHost(href, `/login link ${new URL(href).pathname}`);
  }
}

try {
  await checkAppRedirect();
  await checkLoginLinks();
} catch (err) {
  problems.push(`request failed: ${err instanceof Error ? err.message : String(err)}`);
}

if (problems.length > 0) {
  for (const p of problems) console.error(`FAIL ${p}`);
  process.exit(1);
}
console.log(`Smoke check passed for ${base.origin}`);
