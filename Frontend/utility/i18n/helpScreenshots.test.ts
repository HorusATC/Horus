import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  HELP_SCREENSHOT_DEVICE_SCALE,
  helpScreenshot,
  helpScreenshotBasenames,
  helpScreenshotCssDimensions,
  resolveHelpScreenshotSrc,
} from "./helpScreenshots";
import helpScreenshotDimensions from "./helpScreenshotDimensions.json";

function webpDimensions(buf: Buffer): { width: number; height: number } {
  if (
    buf.toString("ascii", 0, 4) !== "RIFF" ||
    buf.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error("not a WebP file");
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const tag = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const payload = buf.subarray(offset + 8, offset + 8 + size);
    if (tag === "VP8X") {
      return {
        width: 1 + payload.readUIntLE(4, 3),
        height: 1 + payload.readUIntLE(7, 3),
      };
    }
    if (tag === "VP8 ") {
      return {
        width: payload.readUInt16LE(6) & 0x3fff,
        height: payload.readUInt16LE(8) & 0x3fff,
      };
    }
    if (tag === "VP8L") {
      const bits = payload.readUInt32LE(1);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    offset += 8 + size + (size & 1);
  }
  throw new Error("WebP dimensions not found");
}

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
    expect(shot.altKey).toBe("help.roles.imgAlt");
    expect(helpScreenshotCssDimensions(shot.src, "ja")).toEqual({
      cssWidth: 574 / HELP_SCREENSHOT_DEVICE_SCALE,
      cssHeight: 816 / HELP_SCREENSHOT_DEVICE_SCALE,
    });
    expect(helpScreenshotCssDimensions(shot.src, "en")).toEqual({
      cssWidth: 574 / HELP_SCREENSHOT_DEVICE_SCALE,
      cssHeight: 816 / HELP_SCREENSHOT_DEVICE_SCALE,
    });
  });

  it("uses each locale file dimensions for ja/en pairs", () => {
    const src = {
      kind: "locale" as const,
      ja: "fixture-ja.webp",
      en: "fixture-en.webp",
    };
    const dimensions = {
      "fixture-ja.webp": { width: 200, height: 100 },
      "fixture-en.webp": { width: 400, height: 300 },
    };
    const shot = helpScreenshot(src, "help.start.imgAlt", dimensions);
    expect(helpScreenshotCssDimensions(shot.src, "ja", dimensions)).toEqual({
      cssWidth: 200 / HELP_SCREENSHOT_DEVICE_SCALE,
      cssHeight: 100 / HELP_SCREENSHOT_DEVICE_SCALE,
    });
    expect(helpScreenshotCssDimensions(shot.src, "en", dimensions)).toEqual({
      cssWidth: 400 / HELP_SCREENSHOT_DEVICE_SCALE,
      cssHeight: 300 / HELP_SCREENSHOT_DEVICE_SCALE,
    });
  });

  it("matches helpScreenshotDimensions.json to the committed WebP files", () => {
    const dir = path.join(__dirname, "..", "..", "public", "help");
    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".webp"))
      .sort();
    expect(files).toEqual(Object.keys(helpScreenshotDimensions).sort());
    for (const file of files) {
      const actual = webpDimensions(readFileSync(path.join(dir, file)));
      const recorded =
        helpScreenshotDimensions[file as keyof typeof helpScreenshotDimensions];
      expect(actual).toEqual(recorded);
      expect(actual.width % HELP_SCREENSHOT_DEVICE_SCALE).toBe(0);
      expect(actual.height % HELP_SCREENSHOT_DEVICE_SCALE).toBe(0);
    }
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

  it("rejects locale pairs when either file lacks dimensions", () => {
    expect(() =>
      helpScreenshot(
        {
          kind: "locale",
          ja: "home-ja.webp",
          en: "missing-en.webp",
        },
        "help.start.imgAlt"
      )
    ).toThrow(/missing help screenshot dimensions for missing-en\.webp/);
    expect(() =>
      helpScreenshot(
        {
          kind: "locale",
          ja: "missing-ja.webp",
          en: "home-en.webp",
        },
        "help.start.imgAlt"
      )
    ).toThrow(/missing help screenshot dimensions for missing-ja\.webp/);
  });
});
