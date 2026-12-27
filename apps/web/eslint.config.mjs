import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const featureMessage = "Today and Calendar must not import each other.";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypescript,
  globalIgnores(["playwright-report/**", "test-results/**"]),
  {
    rules: {
      // Checks the file an import resolves to, so "@/..." and "../..." are both caught.
      "import/no-restricted-paths": [
        "error",
        {
          // Without this the zones depend on the folder ESLint was started from.
          basePath: import.meta.dirname,
          zones: [
            {
              target: "./src/features/today",
              from: "./src/features/calendar",
              message: featureMessage,
            },
            {
              target: "./src/features/calendar",
              from: "./src/features/today",
              message: featureMessage,
            },
          ],
        },
      ],
      // Architecture section 3: all requests go through the API client.
      "no-restricted-globals": [
        "error",
        {
          globals: [
            { name: "fetch", message: "Use the API client in src/api." },
          ],
          // Also catches window.fetch, globalThis.fetch and self.fetch.
          checkGlobalObject: true,
        },
      ],
    },
  },
  {
    files: ["src/api/**"],
    rules: { "no-restricted-globals": "off" },
  },
]);
