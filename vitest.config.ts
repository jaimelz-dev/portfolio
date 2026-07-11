import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    // jsdom gives component tests a real DOM. Node env can't render React.
    environment: "jsdom",
    // describe/it/expect available without importing in every file.
    globals: true,
    // Registers @testing-library/jest-dom matchers + auto-cleanup.
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next", "dist"],
  },
  resolve: {
    alias: {
      // Mirror tsconfig path alias "@/*" -> "./*".
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
