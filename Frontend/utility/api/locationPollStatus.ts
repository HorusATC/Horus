/**
 * Radar position-feed status derived from location poll outcomes.
 * This is a client UI signal only — not official CST / coast-track symbology.
 */
export type PositionFeedStatus = "live" | "lost";

export type LocationPollOutcome = "ok" | "error";

/** One failed poll shows lost; the next successful poll clears it. */
export function nextPositionFeedStatus(
  outcome: LocationPollOutcome
): PositionFeedStatus {
  return outcome === "ok" ? "live" : "lost";
}
