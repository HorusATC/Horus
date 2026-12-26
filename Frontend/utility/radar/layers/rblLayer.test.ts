import { drawRblLayer, drawRblLine, resolveRblEndpointGeo } from "./rblLayer";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { RadarDrawContext } from "../drawContext";
import type { RblLine } from "@/types/rblTool";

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

function aircraft(callsign: string, lat: number, lon: number): Aircraft {
  return new Aircraft(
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
    textAlign: "left",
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
      resolveRblEndpointGeo({ kind: "aircraft", callsign: "MISSING" }, [])
    ).toBeNull();
  });
});

describe("drawRblLine", () => {
  it("draws nothing when an endpoint is missing", () => {
    const ctx = mockCtx();
    const line: RblLine = {
      start: { kind: "aircraft", callsign: "A" },
      end: { kind: "geo", latitude: 1, longitude: 2 },
    };
    drawRblLine(ctx, line, [], { latitude: 0, longitude: 0 }, { range: 100 });
    expect(ctx.beginPath).not.toHaveBeenCalled();
  });

  it("strokes the line and labels distance for geo endpoints", () => {
    const ctx = mockCtx();
    const line: RblLine = {
      start: { kind: "geo", latitude: 35, longitude: 139 },
      end: { kind: "geo", latitude: 36, longitude: 140 },
    };
    drawRblLine(
      ctx,
      line,
      [],
      { latitude: 35, longitude: 139 },
      { range: 100 }
    );
    expect(ctx.stroke).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
  });

  it("includes CPA when both ends are aircraft", () => {
    const ctx = mockCtx();
    const a = aircraft("A", 35, 139);
    const b = aircraft("B", 35.1, 139.1);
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
    expect(ctx.fillText).toHaveBeenCalled();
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
});
