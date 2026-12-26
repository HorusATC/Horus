import {
  applyDoubleBufferDisplay,
  nextDoubleBufferIndex,
} from "./doubleBufferIndex";

describe("nextDoubleBufferIndex", () => {
  it("toggles between 0 and 1", () => {
    expect(nextDoubleBufferIndex(0)).toBe(1);
    expect(nextDoubleBufferIndex(1)).toBe(0);
  });
});

describe("applyDoubleBufferDisplay", () => {
  it("hides the back buffer and shows the front", () => {
    const front = { style: { display: "none" } } as HTMLCanvasElement;
    const back = { style: { display: "block" } } as HTMLCanvasElement;
    applyDoubleBufferDisplay(front, back);
    expect(back.style.display).toBe("none");
    expect(front.style.display).toBe("block");
  });

  it("tolerates missing canvases", () => {
    expect(() => applyDoubleBufferDisplay(null, undefined)).not.toThrow();
  });
});
