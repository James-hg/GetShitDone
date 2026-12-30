import { useEffect, useState } from "react";

// Today's date and the zone, as this device has them.
function readDevice() {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  return {
    today: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

const AFTER_MIDNIGHT_MS = 100;

// Read again whenever the page is shown again, and when midnight passes.
export function useDevice() {
  const [device, setDevice] = useState(readDevice);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const awaitMidnight = () => {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(
        read,
        midnight.getTime() - now.getTime() + AFTER_MIDNIGHT_MS,
      );
    };
    function read() {
      const next = readDevice();
      // The same object when nothing changed, so that nothing renders again.
      setDevice((last) =>
        last.today === next.today && last.zone === next.zone ? last : next,
      );
      awaitMidnight();
    }
    awaitMidnight();
    // A sleeping device's timers run late, so these are needed as well.
    const events = ["focus", "pageshow", "visibilitychange"];
    events.forEach((name) => window.addEventListener(name, read));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, read));
    };
  }, []);

  return device;
}
