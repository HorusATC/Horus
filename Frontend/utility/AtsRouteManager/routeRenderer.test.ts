import { drawRangeRings } from "./routeRenderer";
import { GLOBAL_SETTINGS } from "../globals/settings";
import type { RangeRingsSetting } from "@/types/rangeRingsSetting";
import type { DisplayRange } from "@/types/displayRange";
import { NM_TO_KM } from "@/utility/measure/rangeBearing";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";

function createMockContext() {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    arc: jest.fn(),
    stroke: jest.fn(),
    fillText: jest.fn(),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
  } as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  GLOBAL_SETTINGS.canvasWidth = 1000;
  GLOBAL_SETTINGS.canvasHeight = 1000;
});

describe("drawRangeRings", () => {
  it("does not draw when enabled=false", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: false, intervalNm: 10 };

    drawRangeRings(ctx, displayRange, settings);

    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    expect(ctx.save).not.toHaveBeenCalled();
  });

  it("draws rings when enabled=true with default interval", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 10 };

    drawRangeRings(ctx, displayRange, settings);

    const maxRadiusNm = 200 / NM_TO_KM;
    const expectedRingCount = Math.floor(maxRadiusNm / 10);
    expect(ctx.arc).toHaveBeenCalledTimes(expectedRingCount);
    expect(ctx.stroke).toHaveBeenCalledTimes(expectedRingCount);
    expect(ctx.fillText).toHaveBeenCalledTimes(expectedRingCount);
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("draws fewer rings with larger interval", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings50: RangeRingsSetting = { enabled: true, intervalNm: 50 };

    drawRangeRings(ctx, displayRange, settings50);

    const maxRadiusNm = 200 / NM_TO_KM;
    const expectedRingCount50 = Math.floor(maxRadiusNm / 50);
    expect(ctx.arc).toHaveBeenCalledTimes(expectedRingCount50);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "50 NM",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("draws more rings with smaller interval", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings5: RangeRingsSetting = { enabled: true, intervalNm: 5 };

    drawRangeRings(ctx, displayRange, settings5);

    const maxRadiusNm = 200 / NM_TO_KM;
    const expectedRingCount5 = Math.floor(maxRadiusNm / 5);
    expect(ctx.arc).toHaveBeenCalledTimes(expectedRingCount5);
  });

  it("draws no rings when maxRadiusNm is less than intervalNm", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 20 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 10 };

    drawRangeRings(ctx, displayRange, settings);

    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("restores canvas state via save/restore", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 50 };

    drawRangeRings(ctx, displayRange, settings);

    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("places east labels at centerX+radiusPx+4, centerY+4 by default", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 50 };
    const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
    const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
    const radiusPx = nmToCanvasRadiusPx(50, GLOBAL_SETTINGS.canvasWidth, 400);

    drawRangeRings(ctx, displayRange, settings);

    expect(ctx.fillText).toHaveBeenCalledWith(
      "50 NM",
      centerX + radiusPx + 4,
      centerY + 4
    );
    expect(ctx.textAlign).toBe("start");
  });

  it("rejects a non east/northEast labelPlacement before save", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 50 };
    expect(() =>
      drawRangeRings(ctx, displayRange, settings, "" as unknown as "east")
    ).toThrow(/invalid range-ring labelPlacement/);
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.restore).not.toHaveBeenCalled();
  });

  it("places east labels at the same coordinates when labelPlacement is east", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 50 };
    const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
    const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
    const radiusPx = nmToCanvasRadiusPx(50, GLOBAL_SETTINGS.canvasWidth, 400);

    drawRangeRings(ctx, displayRange, settings, "east");

    expect(ctx.fillText).toHaveBeenCalledWith(
      "50 NM",
      centerX + radiusPx + 4,
      centerY + 4
    );
  });

  it("places northEast labels at center + (radiusPx+4)/√2 per axis", () => {
    const ctx = createMockContext();
    const displayRange: DisplayRange = { range: 400 };
    const settings: RangeRingsSetting = { enabled: true, intervalNm: 50 };
    const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
    const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
    const radiusPx = nmToCanvasRadiusPx(50, GLOBAL_SETTINGS.canvasWidth, 400);
    const offset = (radiusPx + 4) / Math.SQRT2;

    drawRangeRings(ctx, displayRange, settings, "northEast");

    expect(ctx.textAlign).toBe("center");
    expect(ctx.textBaseline).toBe("middle");
    expect(ctx.fillText).toHaveBeenCalledWith(
      "50 NM",
      centerX + offset,
      centerY - offset
    );
  });
});
