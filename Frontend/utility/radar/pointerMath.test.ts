import { AIRCRAFT_HIT_RADIUS_PX, canvasLocalPoint } from "./pointerMath";

describe("canvasLocalPoint", () => {
  it("subtracts the canvas bounding rect", () => {
    const canvas = {
      getBoundingClientRect: () => ({ left: 10, top: 20 }),
    } as HTMLCanvasElement;
    const event = { clientX: 40, clientY: 60 } as MouseEvent;
    expect(canvasLocalPoint(event, canvas)).toEqual({ x: 30, y: 40 });
  });
});

describe("AIRCRAFT_HIT_RADIUS_PX", () => {
  it("matches the historical hit radius", () => {
    expect(AIRCRAFT_HIT_RADIUS_PX).toBe(30);
  });
});
