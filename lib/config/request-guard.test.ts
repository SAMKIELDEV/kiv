import { describe, expect, it } from "vitest";
import { checkMutatingRequest } from "./request-guard";

const headers = (map: Record<string, string>) => ({
  get: (name: string) => map[name.toLowerCase()] ?? null,
});

describe("checkMutatingRequest", () => {
  it("allows same-origin JSON", () => {
    expect(checkMutatingRequest(headers({
      "content-type": "application/json; charset=utf-8",
      origin: "https://kiv.samkiel.tech", host: "kiv.samkiel.tech", "sec-fetch-site": "same-origin",
    }), { requireJson: true })).toBeNull();
  });
  it("rejects text/plain cross-site form posts", () => {
    expect(checkMutatingRequest(headers({
      "content-type": "text/plain", origin: "https://evil.example", host: "kiv.samkiel.tech",
    }), { requireJson: true })).toMatch(/Content-Type/);
  });
  it("rejects cross-site fetch metadata even with JSON", () => {
    expect(checkMutatingRequest(headers({
      "content-type": "application/json", "sec-fetch-site": "cross-site", host: "kiv.samkiel.tech",
    }), { requireJson: true })).toMatch(/Cross-site/);
  });
  it("rejects a mismatched Origin on bodyless deletes", () => {
    expect(checkMutatingRequest(headers({
      origin: "https://evil.example", host: "kiv.samkiel.tech",
    }))).toMatch(/Origin/);
  });
  it("allows requests without Origin (non-browser clients with a token)", () => {
    expect(checkMutatingRequest(headers({ "content-type": "application/json", host: "kiv.samkiel.tech" }), { requireJson: true })).toBeNull();
  });
});
