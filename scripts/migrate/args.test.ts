import { describe, expect, it } from "vitest";
import { parseMigrationArgs } from "./args";

describe("parseMigrationArgs", () => {
  it("defaults to dry run", () => {
    expect(parseMigrationArgs([])).toEqual({ apply: false, skipConflicts: false, help: false });
  });
  it("requires explicit --apply to write", () => {
    expect(parseMigrationArgs(["--apply"]).apply).toBe(true);
    expect(parseMigrationArgs(["--apply", "--skip-conflicts"]).skipConflicts).toBe(true);
  });
  it("refuses unknown flags and stray --skip-conflicts", () => {
    expect(() => parseMigrationArgs(["--aply"])).toThrow(/Unknown/);
    expect(() => parseMigrationArgs(["--skip-conflicts"])).toThrow(/--apply/);
  });
});
