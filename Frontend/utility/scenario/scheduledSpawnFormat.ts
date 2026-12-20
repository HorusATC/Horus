function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatSignedDuration(
  prefix: "T+" | "T-",
  totalSeconds: number
): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours >= 1) {
    return `${prefix}${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${prefix}${pad2(minutes)}:${pad2(seconds)}`;
}

/** Simulation clock label: `T+MM:SS`, or `T+HH:MM:SS` when ≥ 3600. */
export function formatSimTime(seconds: number): string {
  return formatSignedDuration("T+", seconds);
}

/** Countdown label: `T-MM:SS` / `T-HH:MM:SS`; negatives clamp to 0. */
export function formatCountdown(remainingSeconds: number): string {
  return formatSignedDuration("T-", remainingSeconds);
}

/** Route fragment such as `RJAA→RJTT`; omits empty sides cleanly. */
export function formatRouteLabel(
  origin: string | null | undefined,
  destination: string | null | undefined
): string {
  const from = typeof origin === "string" ? origin.trim() : "";
  const to = typeof destination === "string" ? destination.trim() : "";
  if (from.length === 0 && to.length === 0) {
    return "";
  }
  if (from.length === 0) {
    return to;
  }
  if (to.length === 0) {
    return from;
  }
  return `${from}→${to}`;
}
