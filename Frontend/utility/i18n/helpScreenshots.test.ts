import {
  helpScreenshot,
  helpScreenshotBasenames,
  resolveHelpScreenshotSrc,
} from "./helpScreenshots";

describe("helpScreenshots", () => {
  it("resolves shared files under /help", () => {
    expect(
      resolveHelpScreenshotSrc(
        { kind: "shared", file: "controller-radar.webp" },
        "ja"
      )
    ).toBe("/help/controller-radar.webp");
    expect(
      resolveHelpScreenshotSrc(
        { kind: "shared", file: "controller-radar.webp" },
        "en"
      )
    ).toBe("/help/controller-radar.webp");
  });

  it("resolves locale files for ja and en separately", () => {
    const src = {
      kind: "locale" as const,
      ja: "home-ja.webp",
      en: "home-en.webp",
    };
    expect(resolveHelpScreenshotSrc(src, "ja")).toBe("/help/home-ja.webp");
    expect(resolveHelpScreenshotSrc(src, "en")).toBe("/help/home-en.webp");
  });

  it("builds screenshot metadata from committed dimensions", () => {
    const shot = helpScreenshot(
      { kind: "shared", file: "instruction-memo.webp" },
      "help.roles.imgAlt"
    );
    expect(shot.width).toBeGreaterThan(0);
    expect(shot.height).toBeGreaterThan(0);
    expect(shot.altKey).toBe("help.roles.imgAlt");
  });

  it("lists unique basenames for shared and locale sources", () => {
    const names = helpScreenshotBasenames([
      helpScreenshot(
        { kind: "shared", file: "weather-radar.webp" },
        "help.weather.imgAlt"
      ),
      helpScreenshot(
        { kind: "locale", ja: "home-ja.webp", en: "home-en.webp" },
        "help.start.imgAlt"
      ),
      helpScreenshot(
        { kind: "shared", file: "weather-radar.webp" },
        "help.weather.imgAlt"
      ),
    ]);
    expect(names).toEqual([
      "home-en.webp",
      "home-ja.webp",
      "weather-radar.webp",
    ]);
  });

  it("rejects unknown screenshot files when reading dimensions", () => {
    expect(() =>
      helpScreenshot(
        { kind: "shared", file: "missing-file.webp" },
        "help.start.imgAlt"
      )
    ).toThrow(/missing help screenshot dimensions for missing-file\.webp/);
  });
});
