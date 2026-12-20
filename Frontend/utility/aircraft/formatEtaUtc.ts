import type { EtaTimeZone } from "@/types/dataBlockDisplaySetting";

/**
 * Formats API ETA (ISO 8601 instant) as HH:mm in UTC or fixed UTC+9 (JST),
 * independent of browser timezone. JST has no DST.
 */
export function formatEtaHhMm(
  eta: string | null | undefined,
  timeZone: EtaTimeZone = "UTC"
): string {
  try {
    if (eta == null) return "";
    const trimmed = eta.trim();
    if (!trimmed) return "";
    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) return "";
    const h =
      timeZone === "JST" ? (date.getUTCHours() + 9) % 24 : date.getUTCHours();
    const m = date.getUTCMinutes();
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

export function formatEtaToUtcHhMm(eta: string): string {
  return formatEtaHhMm(eta, "UTC");
}
