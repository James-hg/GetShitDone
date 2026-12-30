// @vitest-environment node
import { expect, test } from "vitest";
import { textColorOn } from "./textColor";

// The contrast of two colors, as WCAG defines it.
function contrast(one: string, two: string) {
  const [light, dark] = [one, two]
    .map((color) => {
      const [red, green, blue] = [1, 3, 5].map((at) => {
        const value = parseInt(color.slice(at, at + 2), 16) / 255;
        return value <= 0.04045
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    })
    .sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

test.each([
  ["#000000", "#ffffff"],
  ["#2563eb", "#ffffff"],
  ["#fde047", "#000000"],
  ["#ffffff", "#000000"],
])("puts %s text in %s", (background, text) => {
  expect(textColorOn(background)).toBe(text);
});

test("can be read on any color", () => {
  const steps = [0, 17, 51, 85, 102, 117, 119, 136, 170, 204, 238, 255];
  const hex = (value: number) => value.toString(16).padStart(2, "0");
  let worst = Infinity;
  for (const red of steps) {
    for (const green of steps) {
      for (const blue of steps) {
        const color = `#${hex(red)}${hex(green)}${hex(blue)}`;
        worst = Math.min(worst, contrast(color, textColorOn(color)));
      }
    }
  }

  // WCAG asks for 4.5 to 1 for small text.
  expect(worst).toBeGreaterThanOrEqual(4.5);
});
