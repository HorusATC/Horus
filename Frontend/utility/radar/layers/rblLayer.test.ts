import { drawRblLayer, drawRblLine, resolveRblEndpointGeo } from "./rblLayer";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { RadarDrawContext } from "../drawContext";
import type { RblLine } from "@/types/rblTool";
import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import * as rangeBearing from "@/utility/measure/rangeBearing";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

jest.mock("@/utility/coordinateManager/CoordinateManager", () => ({
  __esModule: true,
  default: {
    calculateCanvasCoordinates: jest.fn(
      (geo: { latitude: number; longitude: number }) => ({
        x: geo.longitude * 10,
        y: geo.latitude * 10,
      })
    ),
  },
}));

jest.mock("@/utility/measure/rangeBearing", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/measure/rangeBearing")
  >("@/utility/measure/rangeBearing");
  return {
    ...actual,
    haversineDistanceNm: jest.fn(() => 12.5),
    initialBearingDeg: jest.fn(() => 45),
    horizontalCpaSeconds: jest.fn(() => 90),
    formatRblLabel: jest.fn(() => "12.5NM / 045 / CPA 1:30"),
  };
});

function aircraft(
  callsign: string,
  lat: number,
  lon: number,
  track: number | null = null
): Aircraft {
  const ac = new Aircraft(
    callsign,
    { x: 0, y: 0, altitude: 5000 },
    { latitude: lat, longitude: lon },
    { heading: 90, groundSpeed: 250, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 250, altitude: 5000 },
    null,
    "Commercial",
    "A320",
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
  if (track != null) {
    ac.vector.track = track;
  }
  return ac;
}

function mockCtx() {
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
    lineWidth: 1,
    font: "",
    textAlign: "left" as CanvasTextAlign,
  } as unknown as CanvasRenderingContext2D;
}

describe("resolveRblEndpointGeo", () => {
  it("returns geo endpoints as-is", () => {
    expect(
      resolveRblEndpointGeo({ kind: "geo", latitude: 1, longitude: 2 }, [])
    ).toEqual({ latitude: 1, longitude: 2, aircraft: null });
  });

  it("resolves aircraft endpoints from the fleet", () => {
    const ac = aircraft("JAL1", 35, 139);
    expect(
      resolveRblEndpointGeo({ kind: "aircraft", callsign: "JAL1" }, [ac])
    ).toEqual({ latitude: 35, longitude: 139, aircraft: ac });
  });

  it("returns null when the callsign is missing", () => {
    expect(
      resolveRblEndpointGeo({ kind: "aircraft", callsign: "MISSING" }, [
        aircraft("OTHER", 1, 2),
      ])
    ).toBeNull();
  });
});

describe("drawRblLine", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (
      CoordinateManager.calculateCanvasCoordinates as jest.Mock
    ).mockImplementation((geo: { latitude: number; longitude: number }) => ({
      x: geo.longitude * 10,
      y: geo.latitude * 10,
    }));
  });

  it("draws nothing when the start endpoint is missing", () => {
    const ctx = mockCtx();
    const line: RblLine = {
      start: { kind: "aircraft", callsign: "A" },
      end: { kind: "geo", latitude: 1, longitude: 2 },
    };
    drawRblLine(ctx, line, [], { latitude: 0, longitude: 0 }, { range: 100 });
    expect(ctx.beginPath).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("draws nothing when the end endpoint is missing", () => {
    const ctx = mockCtx();
    const line: RblLine = {
      start: { kind: "geo", latitude: 1, longitude: 2 },
      end: { kind: "aircraft", callsign: "A" },
    };
    drawRblLine(ctx, line, [], { latitude: 0, longitude: 0 }, { range: 100 });
    expect(ctx.beginPath).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("skips CPA when only the start end is an aircraft", () => {
    const ctx = mockCtx();
    const a = aircraft("A", 35, 139, 100);
    const line: RblLine = {
      start: { kind: "aircraft", callsign: "A" },
      end: { kind: "geo", latitude: 36, longitude: 140 },
    };
    drawRblLine(
      ctx,
      line,
      [a],
      { latitude: 35, longitude: 139 },
      { range: 100 }
    );
    expect(rangeBearing.horizontalCpaSeconds).not.toHaveBeenCalled();
    expect(rangeBearing.formatRblLabel).toHaveBeenCalledWith(12.5, 45, null);
    expect(ctx.stroke).toHaveBeenCalled();
  });

  it("skips CPA when only the end is an aircraft", () => {
    const ctx = mockCtx();
    const b = aircraft("B", 36, 140, 200);
    const line: RblLine = {
      start: { kind: "geo", latitude: 35, longitude: 139 },
      end: { kind: "aircraft", callsign: "B" },
    };
    drawRblLine(
      ctx,
      line,
      [b],
      { latitude: 35, longitude: 139 },
      { range: 100 }
    );
    expect(rangeBearing.horizontalCpaSeconds).not.toHaveBeenCalled();
    expect(rangeBearing.formatRblLabel).toHaveBeenCalledWith(12.5, 45, null);
    expect(ctx.stroke).toHaveBeenCalled();
  });

  it("strokes the line and labels distance for geo endpoints", () => {
    const ctx = mockCtx();
    const center = { latitude: 35, longitude: 139 };
    const range = { range: 100 };
    const line: RblLine = {
      start: { kind: "geo", latitude: 35, longitude: 139 },
      end: { kind: "geo", latitude: 36, longitude: 140 },
    };
    drawRblLine(ctx, line, [], center, range);
    expect(
      CoordinateManager.calculateCanvasCoordinates
    ).toHaveBeenNthCalledWith(
      1,
      { latitude: 35, longitude: 139 },
      center,
      range
    );
    expect(
      CoordinateManager.calculateCanvasCoordinates
    ).toHaveBeenNthCalledWith(
      2,
      { latitude: 36, longitude: 140 },
      center,
      range
    );
    expect(ctx.strokeStyle).toBe("#67e8f9");
    expect(ctx.lineWidth).toBe(1.5);
    expect(ctx.moveTo).toHaveBeenCalledWith(1390, 350);
    expect(ctx.lineTo).toHaveBeenCalledWith(1400, 360);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(rangeBearing.haversineDistanceNm).toHaveBeenCalledWith(
      { latitude: 35, longitude: 139 },
      { latitude: 36, longitude: 140 }
    );
    expect(rangeBearing.initialBearingDeg).toHaveBeenCalledWith(
      { latitude: 35, longitude: 139 },
      { latitude: 36, longitude: 140 }
    );
    expect(rangeBearing.horizontalCpaSeconds).not.toHaveBeenCalled();
    expect(rangeBearing.formatRblLabel).toHaveBeenCalledWith(12.5, 45, null);
    expect(ctx.fillStyle).toBe("#67e8f9");
    expect(ctx.font).toBe(GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS);
    expect(ctx.textAlign).toBe("center");
    expect(ctx.fillText).toHaveBeenCalledWith(
      "12.5NM / 045 / CPA 1:30",
      (1390 + 1400) / 2,
      (350 + 360) / 2 - 6
    );
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("includes CPA with track when both ends are aircraft", () => {
    const ctx = mockCtx();
    const a = aircraft("A", 35, 139, 100);
    const b = aircraft("B", 35.1, 139.1, 200);
    const line: RblLine = {
      start: { kind: "aircraft", callsign: "A" },
      end: { kind: "aircraft", callsign: "B" },
    };
    drawRblLine(
      ctx,
      line,
      [a, b],
      { latitude: 35, longitude: 139 },
      { range: 100 }
    );
    expect(rangeBearing.horizontalCpaSeconds).toHaveBeenCalledWith(
      { latitude: 35, longitude: 139 },
      { headingDeg: 100, groundSpeedKt: 250 },
      { latitude: 35.1, longitude: 139.1 },
      { headingDeg: 200, groundSpeedKt: 250 }
    );
    expect(rangeBearing.formatRblLabel).toHaveBeenCalledWith(12.5, 45, 90);
  });

  it("falls back to heading when track is missing", () => {
    const ctx = mockCtx();
    const a = aircraft("A", 35, 139);
    const b = aircraft("B", 35.1, 139.1);
    a.vector.track = undefined as unknown as number;
    b.vector.track = undefined as unknown as number;
    const line: RblLine = {
      start: { kind: "aircraft", callsign: "A" },
      end: { kind: "aircraft", callsign: "B" },
    };
    drawRblLine(
      ctx,
      line,
      [a, b],
      { latitude: 35, longitude: 139 },
      { range: 100 }
    );
    expect(rangeBearing.horizontalCpaSeconds).toHaveBeenCalledWith(
      { latitude: 35, longitude: 139 },
      { headingDeg: 90, groundSpeedKt: 250 },
      { latitude: 35.1, longitude: 139.1 },
      { headingDeg: 90, groundSpeedKt: 250 }
    );
  });
});

describe("drawRblLayer", () => {
  it("no-ops when activeRbl is null", () => {
    const ctx = mockCtx();
    const drawContext = {
      ctx,
      canvas: { width: 10, height: 10 } as HTMLCanvasElement,
      snapshot: { activeRbl: null, controllingAircrafts: [] },
    } as unknown as RadarDrawContext;
    drawRblLayer(drawContext);
    expect(ctx.beginPath).not.toHaveBeenCalled();
  });

  it("draws when activeRbl is set", () => {
    const ctx = mockCtx();
    const line: RblLine = {
      start: { kind: "geo", latitude: 35, longitude: 139 },
      end: { kind: "geo", latitude: 36, longitude: 140 },
    };
    const drawContext = {
      ctx,
      canvas: { width: 10, height: 10 } as HTMLCanvasElement,
      snapshot: {
        activeRbl: line,
        controllingAircrafts: [],
        centerCoordinate: { latitude: 35, longitude: 139 },
        displayRange: { range: 100 },
      },
    } as unknown as RadarDrawContext;
    drawRblLayer(drawContext);
    expect(ctx.stroke).toHaveBeenCalled();
  });
});
