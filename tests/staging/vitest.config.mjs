import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  test: { include: ["tests/staging/postgres-adapter.test.mjs"], environment: "node", testTimeout: 30000, hookTimeout: 30000 },
  resolve: { alias: {
    "@":fileURLToPath(new URL("../../src",import.meta.url)),
    "server-only":fileURLToPath(new URL("../stubs/server-only.ts",import.meta.url)),
  }},
});
