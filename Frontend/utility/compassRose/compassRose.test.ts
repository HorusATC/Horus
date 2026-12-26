import {
  COMPASS_ROSE_LABEL_INSET_PX,
  COMPASS_ROSE_MAJOR_STEP_DEG,
  COMPASS_ROSE_MAJOR_TICK_LEN_PX,
  COMPASS_ROSE_MARGIN_PX,
  COMPASS_ROSE_MIN_RADIUS_PX,
  COMPASS_ROSE_MINOR_TICK_LEN_PX,
  COMPASS_ROSE_TICK_STEP_DEG,
  COMPASS_ROSE_TRUE_MARKER,
  COMPASS_ROSE_TRUE_MARKER_INSET_PX,
  compassRoseRadiusPx,
  drawCompassRose,
  formatCompassBearingLabel,
} from "./compassRose";
import { GLOBAL_SETTINGS } from "../globals/settings";

type MockCtx = CanvasRenderingContext2D & {
  save: jest.Mock;
  restore: jest.Mock;
  beginPath: jest.Mock;
  moveTo: jest.Mock;
  lineTo: jest.Mock;
  stroke: jest.Mock;
  fillText: jest.Mock;
};

function createMockContext(): MockCtx {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    fillText: jest.fn(),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
  } as unknown as MockCtx;
}

function fillTextCalls(ctx: MockCtx): Array<[string, number, number]> {
  return ctx.fillText.mock.calls as unknown as Array<[string, number, number]>;
}

function lineToCalls(ctx: MockCtx): Array<[number, number]> {
  return ctx.lineTo.mock.calls as unknown as Array<[number, number]>;
}

function moveToCalls(ctx: MockCtx): Array<[number, number]> {
  return ctx.moveTo.mock.calls as unknown as Array<[number, number]>;
}

beforeEach(() => {
  GLOBAL_SETTINGS.canvasWidth = 1000;
  GLOBAL_SETTINGS.canvasHeight = 1000;
});

describe("compassRoseRadiusPx", () => {
  it("uses the smaller canvas side", () => {
    expect(compassRoseRadiusPx(800, 1200)).toBe(
      800 / 2 - COMPASS_ROSE_MARGIN_PX
    );
    expect(compassRoseRadiusPx(1200, 800)).toBe(
      800 / 2 - COMPASS_ROSE_MARGIN_PX
    );
  });
});

describe("formatCompassBearingLabel", () => {
  it("formats bearings as three digits", () => {
    expect(formatCompassBearingLabel(0)).toBe("000");
    expect(formatCompassBearingLabel(30)).toBe("030");
    expect(formatCompassBearingLabel(90)).toBe("090");
    expect(formatCompassBearingLabel(330)).toBe("330");
  });
});

describe("drawCompassRose", () => {
  it("does not draw when disabled", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, false);
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("draws nothing when radius is below the minimum", () => {
    const side = (COMPASS_ROSE_MIN_RADIUS_PX - 1 + COMPASS_ROSE_MARGIN_PX) * 2;
    GLOBAL_SETTINGS.canvasWidth = side;
    GLOBAL_SETTINGS.canvasHeight = side;
    const ctx = createMockContext();
    drawCompassRose(ctx, true);
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("still draws when radius equals the minimum", () => {
    const side = (COMPASS_ROSE_MIN_RADIUS_PX + COMPASS_ROSE_MARGIN_PX) * 2;
    GLOBAL_SETTINGS.canvasWidth = side;
    GLOBAL_SETTINGS.canvasHeight = side;
    const ctx = createMockContext();
    drawCompassRose(ctx, true);
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
  });

  it("draws 36 ticks and 12 major labels plus a T marker", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, true);

    const expectedTicks = 360 / COMPASS_ROSE_TICK_STEP_DEG;
    const expectedMajors = 360 / COMPASS_ROSE_MAJOR_STEP_DEG;
    expect(ctx.stroke).toHaveBeenCalledTimes(expectedTicks);
    expect(ctx.moveTo).toHaveBeenCalledTimes(expectedTicks);
    expect(ctx.lineTo).toHaveBeenCalledTimes(expectedTicks);

    const labels = fillTextCalls(ctx).map((c) => c[0]);
    const bearingLabels = labels.filter((t) => t !== COMPASS_ROSE_TRUE_MARKER);
    expect(bearingLabels).toHaveLength(expectedMajors);
    expect(bearingLabels).toEqual([
      "000",
      "030",
      "060",
      "090",
      "120",
      "150",
      "180",
      "210",
      "240",
      "270",
      "300",
      "330",
    ]);
    expect(labels.filter((t) => t === COMPASS_ROSE_TRUE_MARKER)).toHaveLength(
      1
    );
  });

  it("places cardinal tick endpoints at north-up bearings", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, true);

    const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
    const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
    const radius = compassRoseRadiusPx(
      GLOBAL_SETTINGS.canvasWidth,
      GLOBAL_SETTINGS.canvasHeight
    );
    const majorInner = radius - COMPASS_ROSE_MAJOR_TICK_LEN_PX;
    const minorInner = radius - COMPASS_ROSE_MINOR_TICK_LEN_PX;

    const moves = moveToCalls(ctx);
    const lines = lineToCalls(ctx);
    const lineCalls = lines.map((to, i) => ({
      to: { x: to[0], y: to[1] },
      from: { x: moves[i]![0], y: moves[i]![1] },
    }));

    const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 5);

    const north = lineCalls.find(
      (l) => Math.abs(l.to.x - centerX) < 1e-6 && l.to.y < centerY
    );
    expect(north).toBeDefined();
    near(north!.to.x, centerX);
    near(north!.to.y, centerY - radius);
    near(north!.from.x, centerX);
    near(north!.from.y, centerY - majorInner);

    const east = lineCalls.find(
      (l) => Math.abs(l.to.y - centerY) < 1e-6 && l.to.x > centerX
    );
    expect(east).toBeDefined();
    near(east!.to.x, centerX + radius);
    near(east!.to.y, centerY);
    near(east!.from.x, centerX + majorInner);
    near(east!.from.y, centerY);

    const south = lineCalls.find(
      (l) => Math.abs(l.to.x - centerX) < 1e-6 && l.to.y > centerY
    );
    expect(south).toBeDefined();
    near(south!.to.x, centerX);
    near(south!.to.y, centerY + radius);
    near(south!.from.x, centerX);
    near(south!.from.y, centerY + majorInner);

    const west = lineCalls.find(
      (l) => Math.abs(l.to.y - centerY) < 1e-6 && l.to.x < centerX
    );
    expect(west).toBeDefined();
    near(west!.to.x, centerX - radius);
    near(west!.to.y, centerY);
    near(west!.from.x, centerX - majorInner);
    near(west!.from.y, centerY);

    const tenDeg = lineCalls.find((l) => {
      const dx = l.to.x - centerX;
      const dy = centerY - l.to.y;
      const bearing = (Math.atan2(dx, dy) * 180) / Math.PI;
      return Math.abs(bearing - 10) < 0.01;
    });
    expect(tenDeg).toBeDefined();
    near(tenDeg!.from.x, centerX + minorInner * Math.sin((10 * Math.PI) / 180));
    near(tenDeg!.from.y, centerY - minorInner * Math.cos((10 * Math.PI) / 180));
  });

  it("places labels just inside the major ticks", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, true);

    const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
    const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
    const radius = compassRoseRadiusPx(
      GLOBAL_SETTINGS.canvasWidth,
      GLOBAL_SETTINGS.canvasHeight
    );
    const labelR =
      radius - COMPASS_ROSE_MAJOR_TICK_LEN_PX - COMPASS_ROSE_LABEL_INSET_PX;
    const trueY = centerY - (labelR - COMPASS_ROSE_TRUE_MARKER_INSET_PX);

    const texts = fillTextCalls(ctx);
    const zero = texts.find((c) => c[0] === "000");
    expect(zero).toBeDefined();
    expect(zero![1]).toBeCloseTo(centerX, 5);
    expect(zero![2]).toBeCloseTo(centerY - labelR, 5);

    const tee = texts.find((c) => c[0] === COMPASS_ROSE_TRUE_MARKER);
    expect(tee).toBeDefined();
    expect(tee![1]).toBeCloseTo(centerX, 5);
    expect(tee![2]).toBeCloseTo(trueY, 5);
    expect(tee![2]).toBeGreaterThan(zero![2]);

    const east = texts.find((c) => c[0] === "090");
    expect(east).toBeDefined();
    expect(east![1]).toBeCloseTo(centerX + labelR, 5);
    expect(east![2]).toBeCloseTo(centerY, 5);
  });

  it("recomputes radius from GLOBAL_SETTINGS canvas size", () => {
    GLOBAL_SETTINGS.canvasWidth = 600;
    GLOBAL_SETTINGS.canvasHeight = 1000;
    const ctx = createMockContext();
    drawCompassRose(ctx, true);

    const centerX = 300;
    const centerY = 500;
    const radius = compassRoseRadiusPx(600, 1000);
    const north = lineToCalls(ctx).find((c) => Math.abs(c[0] - centerX) < 1e-6);
    expect(north).toBeDefined();
    expect(north![1]).toBeCloseTo(centerY - radius, 5);
  });

  it("balances save and restore", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, true);
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
  });

  it("uses subdued range-ring colours and centred text", () => {
    const ctx = createMockContext();
    drawCompassRose(ctx, true);
    expect(ctx.strokeStyle).toBe("#30363d");
    expect(ctx.fillStyle).toBe("#8b949e");
    expect(ctx.lineWidth).toBe(1);
    expect(ctx.textAlign).toBe("center");
    expect(ctx.textBaseline).toBe("middle");
    expect(ctx.font).toMatch(/Arial/);
  });
});
