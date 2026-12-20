import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";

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
    fillText: jest.Mock;
    measureText: jest.Mock;
  };
}

const center = { latitude: 35.55, longitude: 139.78 };
const displayRange = { range: 80 };

function setting(
  overrides: Partial<DataBlockDisplaySetting> = {}
): DataBlockDisplaySetting {
  return {
    squawk: false,
    aircraftType: false,
    eta: true,
    atcClearanceMemo: false,
    etaTimeZone: "UTC",
    ...overrides,
  };
}

function aircraftWithEta(eta: string): Aircraft {
  return new Aircraft(
    "JAL505",
    { x: 500, y: 500, altitude: 15000 },
    { latitude: 35.6, longitude: 139.75 },
    { heading: 90, groundSpeed: 270, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 270, altitude: 15000 },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "NRT",
    "RJTT",
    null,
    eta,
    50,
    50,
    0,
    "HEADING",
    null,
    false,
    false,
    false,
    null,
    null,
    null,
    null,
    false,
    null
  );
}

describe("drawAircraft ETA timezone", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("draws UTC HH:mm when etaTimeZone is UTC", () => {
    const ctx = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      aircraftWithEta("2024-12-13T14:30:00Z"),
      displayRange,
      center,
      setting({ etaTimeZone: "UTC" })
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      "14:30",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("draws JST HH:mm when etaTimeZone is JST", () => {
    const ctx = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      aircraftWithEta("2024-12-13T14:30:00Z"),
      displayRange,
      center,
      setting({ etaTimeZone: "JST" })
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      "23:30",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("omits ETA when eta display is disabled", () => {
    const ctx = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      aircraftWithEta("2024-12-13T14:30:00Z"),
      displayRange,
      center,
      setting({ eta: false, etaTimeZone: "JST" })
    );
    const texts = (ctx.fillText.mock.calls as unknown as Array<[unknown]>).map(
      (c) => String(c[0])
    );
    expect(texts).not.toContain("14:30");
    expect(texts).not.toContain("23:30");
  });

  it("grows labelHitBottomOffsetPx only for a valid ETA when enabled", () => {
    const withEta = DrawAircraft.labelHitBottomOffsetPx(
      aircraftWithEta("2024-12-13T14:30:00Z"),
      setting({ eta: true }),
      false,
      []
    );
    const disabled = DrawAircraft.labelHitBottomOffsetPx(
      aircraftWithEta("2024-12-13T14:30:00Z"),
      setting({ eta: false }),
      false,
      []
    );
    const blank = DrawAircraft.labelHitBottomOffsetPx(
      aircraftWithEta(""),
      setting({ eta: true }),
      false,
      []
    );
    const invalid = DrawAircraft.labelHitBottomOffsetPx(
      aircraftWithEta("not-a-date"),
      setting({ eta: true }),
      false,
      []
    );
    expect(withEta - disabled).toBe(15);
    expect(blank).toBe(disabled);
    expect(invalid).toBe(disabled);
  });
});
