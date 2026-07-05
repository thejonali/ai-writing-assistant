import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["{apps,packages}/**/*.test.ts"],
  },
});
