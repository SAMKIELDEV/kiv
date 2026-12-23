import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
    // Cold imports of the database driver can take several seconds on Windows.
    testTimeout: 30_000,
    // Tests never talk to a real database; keep any stray URL out of reach.
    env: { DATABASE_URL: "" },
  },
});
