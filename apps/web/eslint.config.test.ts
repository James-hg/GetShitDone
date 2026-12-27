// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";

const eslint = new ESLint({ cwd: import.meta.dirname });

// Lints a snippet as if it were saved at filePath. No file is written.
async function brokenRules(filePath: string, code: string) {
  const results = await eslint.lintText(code, {
    filePath,
    // An ignored path must not look like a clean one.
    warnIgnored: true,
  });
  return results.flatMap((result) =>
    result.messages.map((message) => message.ruleId),
  );
}

// The first lint loads every plugin, which can pass Vitest's 5 second default.
describe("feature boundary", { timeout: 30_000 }, () => {
  test.each([
    ["today", "@/features/calendar/CalendarPage"],
    ["today", "../calendar/CalendarPage"],
    ["calendar", "@/features/today/TodayPage"],
    ["calendar", "../today/TodayPage"],
  ])("rejects features/%s importing %s", async (feature, path) => {
    const rules = await brokenRules(
      `src/features/${feature}/example.ts`,
      `export * from "${path}";`,
    );

    expect(rules).toEqual(["import/no-restricted-paths"]);
  });

  test("rejects a dynamic import of the other feature", async () => {
    const rules = await brokenRules(
      "src/features/today/example.ts",
      `export const load = () => import("@/features/calendar/CalendarPage");`,
    );

    expect(rules).toEqual(["import/no-restricted-paths"]);
  });

  test.each([
    ["features/today", "@/features/today/TodayPage"],
    ["features/calendar", "./CalendarPage"],
    ["app", "@/features/calendar/CalendarPage"],
  ])("allows %s importing %s", async (folder, path) => {
    const rules = await brokenRules(
      `src/${folder}/example.ts`,
      `export * from "${path}";`,
    );

    expect(rules).toEqual([]);
  });
});

describe("fetch ban", { timeout: 30_000 }, () => {
  test.each(["fetch", "window.fetch", "globalThis.fetch", "self.fetch"])(
    "rejects %s in a feature",
    async (call) => {
      const rules = await brokenRules(
        "src/features/today/example.ts",
        `export const load = () => ${call}("/items");`,
      );

      expect(rules).toEqual(["no-restricted-globals"]);
    },
  );

  test("allows fetch in src/api", async () => {
    const rules = await brokenRules(
      "src/api/example.ts",
      `export const load = () => fetch("/items");`,
    );

    expect(rules).toEqual([]);
  });
});
