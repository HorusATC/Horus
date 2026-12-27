import type { Locale } from "./locales";
import type { MessageKey } from "./messages";
import helpScreenshotDimensions from "./helpScreenshotDimensions.json";

const HELP_SCREENSHOT_DIR = "/help";
export const HELP_SCREENSHOT_DEVICE_SCALE = 2;

export type HelpScreenshotSrc =
  | { readonly kind: "shared"; readonly file: string }
  | { readonly kind: "locale"; readonly ja: string; readonly en: string };

export type HelpScreenshot = {
  readonly src: HelpScreenshotSrc;
  readonly altKey: MessageKey;
};

type HelpScreenshotDimensionMap = {
  readonly [file: string]: { readonly width: number; readonly height: number };
};

const DIMENSIONS = helpScreenshotDimensions as HelpScreenshotDimensionMap;

function dimensionsFor(
  file: string,
  dimensions: HelpScreenshotDimensionMap
): { width: number; height: number } {
  const entry = dimensions[file];
  if (!entry) {
    throw new Error(`missing help screenshot dimensions for ${file}`);
  }
  return { width: entry.width, height: entry.height };
}

export function helpScreenshot(
  src: HelpScreenshotSrc,
  altKey: MessageKey,
  dimensions: HelpScreenshotDimensionMap = DIMENSIONS
): HelpScreenshot {
  if (src.kind === "shared") {
    dimensionsFor(src.file, dimensions);
  } else {
    dimensionsFor(src.ja, dimensions);
    dimensionsFor(src.en, dimensions);
  }
  return { src, altKey };
}

export function helpScreenshotCssDimensions(
  src: HelpScreenshotSrc,
  locale: Locale,
  dimensions: HelpScreenshotDimensionMap = DIMENSIONS
): { cssWidth: number; cssHeight: number } {
  const file = src.kind === "shared" ? src.file : src[locale];
  const { width, height } = dimensionsFor(file, dimensions);
  return {
    cssWidth: width / HELP_SCREENSHOT_DEVICE_SCALE,
    cssHeight: height / HELP_SCREENSHOT_DEVICE_SCALE,
  };
}

export function resolveHelpScreenshotSrc(
  src: HelpScreenshotSrc,
  locale: Locale
): string {
  const file = src.kind === "shared" ? src.file : src[locale];
  return `${HELP_SCREENSHOT_DIR}/${file}`;
}

export function helpScreenshotBasenames(
  shots: readonly HelpScreenshot[]
): readonly string[] {
  const names = new Set<string>();
  for (const shot of shots) {
    if (shot.src.kind === "shared") {
      names.add(shot.src.file);
    } else {
      names.add(shot.src.ja);
      names.add(shot.src.en);
    }
  }
  return Array.from(names).sort();
}
