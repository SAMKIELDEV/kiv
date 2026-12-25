import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACCOUNTS_URL,
  accountsLoginUrl,
  accountsRegisterUrl,
  appReturnUrl,
  describeRejectedServiceUrl,
  resolveServiceOrigin,
} from "./urls";

describe("resolveServiceOrigin", () => {
  const fallback = DEFAULT_ACCOUNTS_URL;

  it.each([
    [undefined, fallback],
    ["", fallback],
    ["   ", fallback],
    ["https://accounts.samkiel.tech", "https://accounts.samkiel.tech"],
    ["https://accounts.samkiel.tech/", "https://accounts.samkiel.tech"],
    ["  https://accounts.samkiel.tech/login  ", "https://accounts.samkiel.tech"],
    ["http://localhost:3001", "http://localhost:3001"],
    ["http://127.0.0.1:3001/", "http://127.0.0.1:3001"],
  ])("keeps usable value %j", (raw, expected) => {
    expect(resolveServiceOrigin(raw, fallback)).toBe(expected);
  });

  it.each([
    "https://account.samkiel.tech",
    "https://account.samkiel.tech/login",
    "http://accounts.samkiel.tech",
    "javascript:alert(1)",
    "data:text/html,hi",
    "ftp://accounts.samkiel.tech",
    "accounts.samkiel.tech",
    "not a url",
  ])("falls back for %j", (raw) => {
    expect(resolveServiceOrigin(raw, fallback)).toBe(fallback);
  });
});

describe("describeRejectedServiceUrl", () => {
  it("is silent for unset and usable values", () => {
    expect(describeRejectedServiceUrl(undefined, DEFAULT_ACCOUNTS_URL)).toBeNull();
    expect(describeRejectedServiceUrl("https://accounts.samkiel.tech", DEFAULT_ACCOUNTS_URL)).toBeNull();
  });

  it("names the retired host", () => {
    expect(describeRejectedServiceUrl("https://account.samkiel.tech", DEFAULT_ACCOUNTS_URL)).toMatch(
      /retired or not https; using https:\/\/accounts\.samkiel\.tech/,
    );
  });

  it("flags values that do not parse", () => {
    expect(describeRejectedServiceUrl("accounts", DEFAULT_ACCOUNTS_URL)).toMatch(/not a valid URL/);
  });
});

describe("accounts links", () => {
  const returnTo = "https://kiv.samkiel.tech/app/settings?tab=reminders";

  it("builds the sign-in link with an encoded redirect", () => {
    const url = new URL(accountsLoginUrl(returnTo, undefined, "https://accounts.samkiel.tech"));
    expect(url.origin).toBe("https://accounts.samkiel.tech");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("redirect")).toBe(returnTo);
    expect(url.searchParams.has("error")).toBe(false);
  });

  it("adds the reason when the session expired", () => {
    const url = new URL(accountsLoginUrl(returnTo, "session_expired", "https://accounts.samkiel.tech"));
    expect(url.searchParams.get("error")).toBe("session_expired");
  });

  it("builds the sign-up link on the same host, keeping the redirect", () => {
    const url = new URL(accountsRegisterUrl(returnTo, "https://accounts.samkiel.tech"));
    expect(url.href.startsWith("https://accounts.samkiel.tech/register?")).toBe(true);
    expect(url.searchParams.get("redirect")).toBe(returnTo);
  });

  it("uses the current accounts host by default, never the retired one", () => {
    expect(accountsLoginUrl(returnTo)).toMatch(/^https:\/\/accounts\.samkiel\.tech\/login\?/);
    expect(accountsRegisterUrl(returnTo)).toMatch(/^https:\/\/accounts\.samkiel\.tech\/register\?/);
  });
});

describe("appReturnUrl", () => {
  const origin = "https://kiv.samkiel.tech";

  it.each([
    ["/app", "https://kiv.samkiel.tech/app"],
    ["/app/settings", "https://kiv.samkiel.tech/app/settings"],
    ["/app/entry/2026-12-01?from=history", "https://kiv.samkiel.tech/app/entry/2026-12-01?from=history"],
  ])("keeps the page that was asked for: %s", (path, expected) => {
    expect(appReturnUrl(origin, path)).toBe(expected);
  });

  it.each([
    "/login",
    "/",
    "/application",
    "/app/../login",
    "//evil.com/app",
    "/%5Cevil.com",
    "https://evil.com/app",
    "javascript:alert(1)",
  ])("returns to /app for %s", (path) => {
    expect(appReturnUrl(origin, path)).toBe("https://kiv.samkiel.tech/app");
  });
});
