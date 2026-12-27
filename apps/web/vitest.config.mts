import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Reads the "@/..." alias from tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    // e2e/ holds Playwright tests, which Vitest cannot run.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
