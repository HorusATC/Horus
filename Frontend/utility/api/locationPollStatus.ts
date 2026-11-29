/**
 * Radar position-feed status derived from location poll outcomes.
 * This is a client UI signal only — not official CST / coast-track symbology.
 */
export type PositionFeedStatus = "live" | "lost";

export type LocationPollOutcome = "ok" | "error";

/** One failed poll shows lost; the next successful poll clears it. */
export function nextPositionFeedStatus(
  _current: PositionFeedStatus,
  outcome: LocationPollOutcome
): PositionFeedStatus {
  return outcome === "ok" ? "live" : "lost";
}

export function positionFeedStatusFromFetchKind(
  kind: "ok" | "error"
): PositionFeedStatus {
  return nextPositionFeedStatus("live", kind);
}
