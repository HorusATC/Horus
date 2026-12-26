import {
  RADAR_DRAW_LAYER_ORDER,
  RADAR_DRAW_LAYERS,
  radarDrawLayerIds,
} from "./layerRegistry";

describe("RADAR_DRAW_LAYERS", () => {
  it("keeps the historical z-order", () => {
    expect(radarDrawLayerIds()).toEqual([
      "background",
      "map",
      "weather",
      "rangeRings",
      "runways",
      "compassRose",
      "aircraft",
      "rbl",
    ]);
  });

  it("matches RADAR_DRAW_LAYER_ORDER", () => {
    expect(radarDrawLayerIds()).toEqual([...RADAR_DRAW_LAYER_ORDER]);
  });

  it("binds a draw function for every layer id", () => {
    for (const layer of RADAR_DRAW_LAYERS) {
      expect(typeof layer.draw).toBe("function");
      expect(RADAR_DRAW_LAYER_ORDER).toContain(layer.id);
    }
  });

  it("has the same length as the order list", () => {
    expect(RADAR_DRAW_LAYERS).toHaveLength(RADAR_DRAW_LAYER_ORDER.length);
  });
});
