import { clearCanvas, resetCanvas2dState } from "./canvasFrame";

function mockCtx(): CanvasRenderingContext2D {
  return {
    setTransform: jest.fn(),
    globalAlpha: 0.5,
    globalCompositeOperation: "multiply",
    lineWidth: 9,
    lineCap: "round",
    lineJoin: "round",
    setLineDash: jest.fn(),
    shadowBlur: 4,
    shadowColor: "red",
    fillStyle: "",
    fillRect: jest.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe("resetCanvas2dState", () => {
  it("restores the 2d defaults used by the radar frame", () => {
    const ctx = mockCtx();
    resetCanvas2dState(ctx);
    expect(ctx.setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0);
    expect(ctx.globalAlpha).toBe(1);
    expect(ctx.globalCompositeOperation).toBe("source-over");
    expect(ctx.lineWidth).toBe(1);
    expect(ctx.lineCap).toBe("butt");
    expect(ctx.lineJoin).toBe("miter");
    expect(ctx.setLineDash).toHaveBeenCalledWith([]);
    expect(ctx.shadowBlur).toBe(0);
    expect(ctx.shadowColor).toBe("transparent");
  });
});

describe("clearCanvas", () => {
  it("fills the canvas black", () => {
    const ctx = mockCtx();
    const canvas = { width: 100, height: 50 } as HTMLCanvasElement;
    clearCanvas(ctx, canvas);
    expect(ctx.fillStyle).toBe("black");
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 100, 50);
  });
});
