import { describe, expect, it } from "vitest";
import { originFromHeaders } from "./request-origin";

function headers(values: Record<string, string>) {
  return new Headers(values);
}

describe("originFromHeaders", () => {
  it("prefers the configured app URL", () => {
    expect(originFromHeaders(headers({ host: "preview.vercel.app" }), "https://kiv.samkiel.tech/")).toBe(
      "https://kiv.samkiel.tech",
    );
  });

  it("uses the forwarded host and protocol", () => {
    expect(
      originFromHeaders(
        headers({ "x-forwarded-host": "kiv.samkiel.tech", "x-forwarded-proto": "https", host: "internal" }),
        undefined,
      ),
    ).toBe("https://kiv.samkiel.tech");
  });

  it("uses http for localhost", () => {
    expect(originFromHeaders(headers({ host: "localhost:3000" }), undefined)).toBe("http://localhost:3000");
  });

  it("assumes https for other hosts without a forwarded protocol", () => {
    expect(originFromHeaders(headers({ host: "kiv.samkiel.tech" }), undefined)).toBe("https://kiv.samkiel.tech");
  });

  it("falls back to production rather than localhost when nothing is known", () => {
    expect(originFromHeaders(headers({}), undefined)).toBe("https://kiv.samkiel.tech");
  });

  it("refuses plain http for public hosts", () => {
    expect(
      originFromHeaders(headers({ host: "kiv.samkiel.tech", "x-forwarded-proto": "http" }), undefined),
    ).toBe("https://kiv.samkiel.tech");
  });
});
