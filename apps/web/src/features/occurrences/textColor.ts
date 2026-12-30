// Black or white, whichever stands out more from a "#rrggbb" background. The
// better of the two has a contrast of at least 4.5 to 1 on every color.
export function textColorOn(background: string): "#000000" | "#ffffff" {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const value = parseInt(background.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  // Relative luminance, as WCAG defines it.
  const luminance = 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  const againstWhite = 1.05 / (luminance + 0.05);
  const againstBlack = (luminance + 0.05) / 0.05;
  return againstWhite >= againstBlack ? "#ffffff" : "#000000";
}
