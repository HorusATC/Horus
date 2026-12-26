import type { PositionHistoryPoint } from "./aircraftClass";
import {
  getNewestHistoryRecordedAtMs,
  isTrackHistoryFreshForDraw,
  selectTrackDisplaySamples,
  trackDisplayOffsetsSec,
  TRACK_DISPLAY_DOT_COUNT,
  TRACK_DISPLAY_INTERVAL_SEC,
  TRACK_DISPLAY_OFFSETS_SEC,
} from "./trackHistoryDisplaySamples";

function pt(
  offsetSecFromNow: number,
  nowMs: number,
  lat = 35,
  lon = 139
): PositionHistoryPoint {
  return {
    latitude: lat,
    longitude: lon,
    altitude: 10000,
    recordedAt: new Date(nowMs - offsetSecFromNow * 1000).toISOString(),
  };
}

describe("trackDisplayOffsetsSec", () => {
  it("defaults to [10, 20, 30]", () => {
    expect(
      trackDisplayOffsetsSec(
        TRACK_DISPLAY_DOT_COUNT,
        TRACK_DISPLAY_INTERVAL_SEC
      )
    ).toEqual([10, 20, 30]);
    expect([...TRACK_DISPLAY_OFFSETS_SEC]).toEqual([10, 20, 30]);
  });

  it("builds custom count×interval offsets", () => {
    expect(trackDisplayOffsetsSec(2, 15)).toEqual([15, 30]);
    expect(trackDisplayOffsetsSec(4, 5)).toEqual([5, 10, 15, 20]);
  });

  it("returns empty offsets when count is 0", () => {
    expect(trackDisplayOffsetsSec(0, 10)).toEqual([]);
  });
});

describe("selectTrackDisplaySamples", () => {
  it("picks one sample at or before each of 10/20/30s deadlines", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const history: PositionHistoryPoint[] = [
      pt(35, now),
      pt(22, now),
      pt(12, now),
      pt(11, now),
      pt(8, now),
      pt(3, now),
    ];

    const selected = selectTrackDisplaySamples(history, now);
    expect(selected).toHaveLength(TRACK_DISPLAY_DOT_COUNT);

    const agesSec = selected.map((p) =>
      Math.round((now - Date.parse(p.recordedAt)) / 1000)
    );
    expect(agesSec[0]).toBeGreaterThanOrEqual(10);
    expect(agesSec[0]).toBeLessThanOrEqual(12);
    expect(agesSec[1]).toBeGreaterThanOrEqual(20);
    expect(agesSec[1]).toBeLessThanOrEqual(22);
    expect(agesSec[2]).toBeGreaterThanOrEqual(30);
    expect(agesSec[2]).toBeLessThanOrEqual(35);
  });

  it("returns empty when history does not reach the first offset (10s)", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const history: PositionHistoryPoint[] = [pt(3, now), pt(1, now)];
    const selected = selectTrackDisplaySamples(history, now);
    expect(selected).toHaveLength(0);
  });

  it("deduplicates when the same sample is the best for multiple offsets", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const only = pt(100, now);
    const history: PositionHistoryPoint[] = [only, pt(5, now)];
    const selected = selectTrackDisplaySamples(history, now);
    expect(selected).toHaveLength(1);
    expect(selected[0]).toEqual(only);
  });

  it("derives offsets from dot count and interval", () => {
    expect(TRACK_DISPLAY_DOT_COUNT).toBe(3);
    expect(TRACK_DISPLAY_INTERVAL_SEC).toBe(10);
    expect([...TRACK_DISPLAY_OFFSETS_SEC]).toEqual([10, 20, 30]);
  });

  it("uses wall lookback = sim offset / speedMultiplier so trails match sim time", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const speed = 10;
    const history: PositionHistoryPoint[] = [
      pt(5, now),
      pt(3.5, now),
      pt(2.5, now),
      pt(1.5, now),
      pt(0.5, now),
    ];
    const selected = selectTrackDisplaySamples(history, now, speed);
    expect(selected).toHaveLength(3);
    const agesSec = selected.map(
      (p) => (now - Date.parse(p.recordedAt)) / 1000
    );
    expect(agesSec[0]).toBeGreaterThanOrEqual(1);
    expect(agesSec[0]).toBeLessThanOrEqual(1.6);
    expect(agesSec[1]).toBeGreaterThanOrEqual(2);
    expect(agesSec[1]).toBeLessThanOrEqual(2.6);
    expect(agesSec[2]).toBeGreaterThanOrEqual(3);
    expect(agesSec[2]).toBeLessThanOrEqual(3.6);
  });

  it("returns no samples when count is 0", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const history: PositionHistoryPoint[] = [
      pt(35, now),
      pt(22, now),
      pt(12, now),
    ];
    expect(selectTrackDisplaySamples(history, now, 1, 0, 10)).toEqual([]);
  });

  it("applies custom count and interval while keeping speed scaling", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const speed = 5;
    const history: PositionHistoryPoint[] = [
      pt(8, now),
      pt(6.2, now),
      pt(3.2, now),
      pt(1.5, now),
      pt(0.5, now),
    ];
    // offsets [15, 30] sim-sec → wall 3s / 6s at 5×
    const selected = selectTrackDisplaySamples(history, now, speed, 2, 15);
    expect(selected).toHaveLength(2);
    const agesSec = selected.map(
      (p) => (now - Date.parse(p.recordedAt)) / 1000
    );
    expect(agesSec[0]).toBeGreaterThanOrEqual(3);
    expect(agesSec[0]).toBeLessThanOrEqual(3.5);
    expect(agesSec[1]).toBeGreaterThanOrEqual(6);
    expect(agesSec[1]).toBeLessThanOrEqual(6.5);
  });
});

describe("getNewestHistoryRecordedAtMs / isTrackHistoryFreshForDraw", () => {
  it("returns newest timestamp", () => {
    const now = Date.parse("2026-04-04T12:00:00.000Z");
    const history: PositionHistoryPoint[] = [pt(30, now), pt(5, now)];
    expect(getNewestHistoryRecordedAtMs(history)).toBe(now - 5_000);
  });

  it("isTrackHistoryFreshForDraw is false when newest sample exceeds max age", () => {
    const nowMs = 1_700_000_000_000;
    const history: PositionHistoryPoint[] = [
      {
        latitude: 35,
        longitude: 139,
        altitude: 10_000,
        recordedAt: new Date(nowMs - 20_000).toISOString(),
      },
    ];
    expect(isTrackHistoryFreshForDraw(history, nowMs, 10_000)).toBe(false);
  });

  it("isTrackHistoryFreshForDraw is false for empty history", () => {
    expect(isTrackHistoryFreshForDraw([], Date.now())).toBe(false);
  });
});
