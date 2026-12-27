// Safari on macOS skips links and buttons on Tab unless Option is held.
export function tabKey(browserName: string) {
  return browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Tab"
    : "Tab";
}
