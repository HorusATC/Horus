import type { RadarDrawContext, RadarDrawLayer } from "./drawContext";

const drawA = jest.fn();
const drawB = jest.fn();

const mockLayers: RadarDrawLayer[] = [
  {
    id: "background",
    draw: (ctx) => {
      drawA(ctx);
    },
  },
  {
    id: "map",
    draw: (ctx) => {
      drawB(ctx);
    },
  },
];

jest.mock("./layerRegistry", () => ({
  get RADAR_DRAW_LAYERS() {
    return mockLayers;
  },
}));

import { drawRadarFrame } from "./drawFrame";

describe("drawRadarFrame", () => {
  beforeEach(() => {
    drawA.mockClear();
    drawB.mockClear();
  });

  it("invokes every registered layer in order", () => {
    const drawContext = { ctx: {} } as RadarDrawContext;
    drawRadarFrame(drawContext);
    expect(drawA).toHaveBeenCalledWith(drawContext);
    expect(drawB).toHaveBeenCalledWith(drawContext);
    expect(drawA.mock.invocationCallOrder[0]).toBeLessThan(
      drawB.mock.invocationCallOrder[0]!
    );
  });
});
