import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";
import {
  TRACK_DISPLAY_DOT_COUNT,
  TRACK_DISPLAY_INTERVAL_SEC,
} from "./trackHistoryDisplaySamples";

function createMockContext() {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    fill: jest.fn(),
    fillText: jest.fn(),
    fillRect: jest.fn(),
    arc: jest.fn(),
    setLineDash: jest.fn(),
    measureText: jest.fn((text: string) => ({
      width: String(text).length * 8,
    })),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
  } as unknown as CanvasRenderingContext2D & {
    arc: jest.Mock;
    fill: jest.Mock;
  };
}

const center = { latitude: 35.55, longitude: 139.78 };
const displayRange = { range: 80 };

const dataBlock: DataBlockDisplaySetting = {
  squawk: false,
  aircraftType: false,
  eta: false,
  atcClearanceMemo: false,
  etaTimeZone: "UTC",
};

function historyDotArcCount(
  ctx: CanvasRenderingContext2D & { arc: jest.Mock }
): number {
  const calls = ctx.arc.mock.calls as Array<[number, number, number]>;
  return calls.filter((c) => c[2] === 2).length;
}

function aircraftWithHistory(nowMs: number): Aircraft {
  const ac = new Aircraft(
    "JAL101",
    { x: 500, y: 500, altitude: 10000 },
    { latitude: 35.6, longitude: 139.75 },
    { heading: 90, groundSpeed: 250, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 250, altitude: 10000 },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "NRT",
    "RJAA",
    null,
    "14:30",
    50,
    50,
    0
  );
  ac.positionHistory = [
    {
      latitude: 35.59,
      longitude: 139.74,
      altitude: 10000,
      recordedAt: new Date(nowMs - 35_000).toISOString(),
    },
    {
      latitude: 35.595,
      longitude: 139.745,
      altitude: 10000,
      recordedAt: new Date(nowMs - 22_000).toISOString(),
    },
    {
      latitude: 35.598,
      longitude: 139.748,
      altitude: 10000,
      recordedAt: new Date(nowMs - 12_000).toISOString(),
    },
    {
      latitude: 35.599,
      longitude: 139.749,
      altitude: 10000,
      recordedAt: new Date(nowMs - 1_000).toISOString(),
    },
  ];
  return ac;
}

describe("DrawAircraft track history display", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("passes an empty runways array by default to threshold readout", () => {
    const ctx = createMockContext();
    const nowMs = Date.parse("2026-04-04T12:00:00.000Z");
    jest.spyOn(Date, "now").mockReturnValue(nowMs);
    const ac = aircraftWithHistory(nowMs);
    const spy = jest.spyOn(DrawAircraft, "thresholdReadoutLine");

    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);

    expect(spy).toHaveBeenCalledWith(ac, []);
  });

  it("draws default history dots when trackHistoryDisplay is omitted", () => {
    const ctx = createMockContext();
    const nowMs = Date.parse("2026-04-04T12:00:00.000Z");
    jest.spyOn(Date, "now").mockReturnValue(nowMs);
    const ac = aircraftWithHistory(nowMs);

    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);

    expect(TRACK_DISPLAY_DOT_COUNT).toBe(3);
    expect(TRACK_DISPLAY_INTERVAL_SEC).toBe(10);
    expect(historyDotArcCount(ctx)).toBe(3);
  });

  it("draws no history dots when count is 0", () => {
    const ctx = createMockContext();
    const nowMs = Date.parse("2026-04-04T12:00:00.000Z");
    jest.spyOn(Date, "now").mockReturnValue(nowMs);
    const ac = aircraftWithHistory(nowMs);

    DrawAircraft.drawAircraft(
      ctx,
      ac,
      displayRange,
      center,
      dataBlock,
      false,
      1,
      nowMs,
      null,
      1,
      [],
      { count: 0, intervalSec: 10 }
    );

    expect(historyDotArcCount(ctx)).toBe(0);
  });

  it("draws two history dots for count 2 at the default 10s interval", () => {
    const ctx = createMockContext();
    const nowMs = Date.parse("2026-04-04T12:00:00.000Z");
    jest.spyOn(Date, "now").mockReturnValue(nowMs);
    const ac = aircraftWithHistory(nowMs);

    DrawAircraft.drawAircraft(
      ctx,
      ac,
      displayRange,
      center,
      dataBlock,
      false,
      1,
      nowMs,
      null,
      1,
      [],
      { count: 2, intervalSec: TRACK_DISPLAY_INTERVAL_SEC }
    );

    // Must differ from the omitted-param default (3 dots at 10/20/30).
    expect(historyDotArcCount(ctx)).toBe(2);
  });

  it("uses a custom interval so 15s offsets differ from the 10s default trio", () => {
    const ctx = createMockContext();
    const nowMs = Date.parse("2026-04-04T12:00:00.000Z");
    jest.spyOn(Date, "now").mockReturnValue(nowMs);
    const ac = aircraftWithHistory(nowMs);
    // History ages 35/22/12/1: offsets [15,30,45] → two samples; [10,20,30] → three.
    DrawAircraft.drawAircraft(
      ctx,
      ac,
      displayRange,
      center,
      dataBlock,
      false,
      1,
      nowMs,
      null,
      1,
      [],
      { count: 3, intervalSec: 15 }
    );

    expect(historyDotArcCount(ctx)).toBe(2);
  });
});
