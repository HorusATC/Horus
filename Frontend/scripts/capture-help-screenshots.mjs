#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  makeTools,
  sleep,
} from "../../.cursor/skills/verify-horus/harness.mjs";
import {
  ROOT,
  doctor,
  down,
  up,
  urls,
} from "../../.cursor/skills/verify-horus/stack.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(SCRIPT_DIR, "..");
const VERIFY_DIR = path.resolve(ROOT, ".cursor/skills/verify-horus");
const OUT_DIR = path.join(FRONTEND_DIR, "public", "help");
const VIEWPORT = { width: 1440, height: 900 };
const DEVICE_SCALE_FACTOR = 2;
const META_PATH = path.join(
  FRONTEND_DIR,
  "utility/i18n/helpScreenshotDimensions.json"
);
const WEBP_QUALITY = 72;

const FILES = {
  homeJa: "home-ja.webp",
  homeEn: "home-en.webp",
  fpsJa: "flight-plan-setup-ja.webp",
  fpsEn: "flight-plan-setup-en.webp",
  radar: "controller-radar.webp",
  instruction: "instruction-memo.webp",
  weather: "weather-radar.webp",
  operatorControls: "operator-controls.webp",
  operator: "operator-panel.webp",
  session: "session-recording.webp",
};

function ensurePlaywright() {
  if (!existsSync(path.join(VERIFY_DIR, "node_modules", "playwright-core"))) {
    execFileSync("npm", ["ci", "--no-audit", "--no-fund"], {
      cwd: VERIFY_DIR,
      stdio: "inherit",
    });
  }
}

function clearStaleOutputs() {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const name of [
    ...Object.values(FILES),
    "operator-panel.webp",
    "_probe.webp",
  ]) {
    const stem = name.replace(/\.webp$/, "");
    for (const ext of [".webp", ".png"]) {
      rmSync(path.join(OUT_DIR, stem + ext), { force: true });
    }
  }
}

function webpSize(buf) {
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

function intersect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return {
    x,
    y,
    width: Math.max(0, right - x),
    height: Math.max(0, bottom - y),
  };
}

async function shotClip(page, fileName, clip) {
  const rounded = {
    x: Math.max(0, Math.round(clip.x)),
    y: Math.max(0, Math.round(clip.y)),
    width: Math.max(1, Math.round(clip.width)),
    height: Math.max(1, Math.round(clip.height)),
  };
  const client = await page.context().newCDPSession(page);
  const { data } = await client.send("Page.captureScreenshot", {
    format: "webp",
    quality: WEBP_QUALITY,
    clip: {
      ...rounded,
      scale: DEVICE_SCALE_FACTOR,
    },
  });
  await client.detach();
  const buf = Buffer.from(data, "base64");
  const out = path.join(OUT_DIR, fileName);
  writeFileSync(out, buf);
  const size = webpSize(buf);
  return {
    fileName,
    width: size.width,
    height: size.height,
    cssWidth: rounded.width,
    cssHeight: rounded.height,
    bytes: buf.length,
  };
}

async function shotPage(page, fileName) {
  return shotClip(page, fileName, {
    x: 0,
    y: 0,
    width: VIEWPORT.width,
    height: VIEWPORT.height,
  });
}

async function shotVisible(page, locator, fileName, scrollContainer) {
  const target = typeof locator === "string" ? page.locator(locator) : locator;
  await target.first().waitFor({ state: "visible", timeout: 30_000 });
  await target.first().evaluate((el) => {
    el.scrollIntoView({ block: "center", inline: "nearest" });
  });
  await sleep(400);
  const box = await target.first().boundingBox();
  if (!box) throw new Error(`missing box for ${fileName}`);
  let clip = {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
  };
  if (scrollContainer) {
    const container =
      typeof scrollContainer === "string"
        ? page.locator(scrollContainer)
        : scrollContainer;
    const containerBox = await container.first().boundingBox();
    if (!containerBox)
      throw new Error(`missing scroll container for ${fileName}`);
    clip = intersect(clip, containerBox);
  }
  clip = intersect(clip, {
    x: 0,
    y: 0,
    width: VIEWPORT.width,
    height: VIEWPORT.height,
  });
  if (clip.width < 8 || clip.height < 8) {
    throw new Error(`empty visible clip for ${fileName}`);
  }
  return shotClip(page, fileName, clip);
}

async function clickLocale(page, locale) {
  const name = locale === "ja" ? "日本語" : "EN";
  await page.getByRole("button", { name, exact: true }).click();
  await sleep(300);
}

async function waitForWeatherAlertRows(frontendUrl) {
  const end = Date.now() + 20_000;
  for (;;) {
    const text = await fetch(frontendUrl + "/api/session/events.jsonl").then(
      (res) => (res.ok ? res.text() : "")
    );
    if (text.includes("WEATHER_ALERT_CHANGE")) return;
    if (Date.now() > end) {
      throw new Error("weather alert events did not appear");
    }
    await sleep(400);
  }
}

async function capture(frontendUrl) {
  ensurePlaywright();
  const { chromium } = await import(
    pathToFileURL(
      path.join(VERIFY_DIR, "node_modules/playwright-core/index.mjs")
    ).href
  );
  clearStaleOutputs();
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
    ...(process.env.HORUS_VERIFY_CHROME
      ? { executablePath: process.env.HORUS_VERIFY_CHROME }
      : { channel: "chrome" }),
  });
  const record = () => {};
  const t = makeTools({
    feature: "help-screenshots",
    browser,
    urls: { frontend: frontendUrl },
    dir: path.join(ROOT, ".verify", "help-screenshots"),
    record,
  });
  const results = [];
  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);

    await page.goto(frontendUrl + "/", { waitUntil: "networkidle" });
    await clickLocale(page, "ja");
    await page.getByRole("link", { name: /使い方|HOW TO USE/ }).waitFor();
    await sleep(500);
    results.push(await shotPage(page, FILES.homeJa));

    await clickLocale(page, "en");
    await page.getByRole("link", { name: /HOW TO USE|使い方/ }).waitFor();
    await sleep(500);
    results.push(await shotPage(page, FILES.homeEn));

    await page.goto(frontendUrl + "/flight-plan-setup", {
      waitUntil: "networkidle",
    });
    await clickLocale(page, "ja");
    await page
      .getByRole("button", { name: /経路付きサンプル|Sample with routes/ })
      .click();
    await page
      .getByText(/この計画には 28 機|28 aircraft on this plan/)
      .waitFor();
    const routed = page.getByRole("button", {
      name: /^JAL101\s*IMMEDIATE\s*RJBB → RJAA\s*ISPUM/,
    });
    await routed.waitFor();
    await routed.click();
    await page.getByRole("heading", { name: /^(経路|Route)$/ }).waitFor();
    await sleep(600);
    results.push(await shotPage(page, FILES.fpsJa));

    await clickLocale(page, "en");
    await page.getByRole("heading", { name: "Plan the flight" }).waitFor();
    await page.getByRole("heading", { name: "Route", exact: true }).waitFor();
    await sleep(600);
    results.push(await shotPage(page, FILES.fpsEn));

    await page.goto(frontendUrl + "/", { waitUntil: "networkidle" });
    const list = await t.startFromHome(page, /^START WITH SAMPLE/);
    await page.waitForURL(/\/controller/);
    await page.getByTestId("radar-area").locator("canvas").first().waitFor();
    await sleep(2000);
    const callsign = list[0]?.callsign ?? "JAL505";
    await t.pick(page, callsign);
    await sleep(800);
    results.push(
      await shotVisible(page, '[data-testid="radar-area"]', FILES.radar)
    );

    const memo = page
      .locator("h3", { hasText: "INSTRUCTION MEMO" })
      .locator("..");
    results.push(await shotVisible(page, memo, FILES.instruction));

    await page.goto(frontendUrl + "/", { waitUntil: "networkidle" });
    await page
      .locator('input[type="file"]')
      .setInputFiles(
        path.join(ROOT, "Frontend/public/samples/tokyo-weather-scenario.json")
      );
    await t.poll(async () => {
      const aircraft = await t.get("/api/aircraft/location/all");
      return aircraft.length >= 1 ? aircraft : null;
    });
    await page.waitForURL(/\/controller/);
    await page.getByTestId("radar-area").locator("canvas").first().waitFor();
    await waitForWeatherAlertRows(frontendUrl);
    await sleep(1500);
    results.push(
      await shotVisible(page, '[data-testid="radar-area"]', FILES.weather)
    );

    await page.goto(frontendUrl + "/operator", {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("radar-area").locator("canvas").first().waitFor();
    await sleep(1500);
    const weatherAircraft = await t.get("/api/aircraft/location/all");
    const operatorCallsign =
      weatherAircraft.find((a) => a.weatherAlert)?.callsign ??
      weatherAircraft[0]?.callsign;
    if (operatorCallsign) {
      await t.pick(page, operatorCallsign);
    }
    const panel = page.locator(".controlPanel");
    await panel.evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.getByRole("button", { name: "EXECUTE COMMAND" }).waitFor();
    const controls = page
      .getByRole("button", { name: "EXECUTE COMMAND" })
      .locator("xpath=ancestor::div[contains(@class,'bg-atc-surface')][1]");
    results.push(
      await shotVisible(page, controls, FILES.operatorControls, panel)
    );

    const autoSpawn = page.getByTestId("auto-spawn-panel");
    await autoSpawn.scrollIntoViewIfNeeded();
    await sleep(400);
    results.push(await shotVisible(page, autoSpawn, FILES.operator, panel));

    const session = page.getByTestId("session-recording-panel");
    await session.evaluate((el) => {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    });
    await session.getByText("SCENARIO", { exact: true }).waitFor();
    const weatherToggle = session.getByRole("button", {
      name: /^WEATHER ALERTS/,
    });
    if ((await weatherToggle.getAttribute("aria-expanded")) !== "true") {
      await weatherToggle.click();
    }
    await session.getByTestId("session-weather-alert-list").waitFor({
      timeout: 15_000,
    });
    await session.evaluate((el) => {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    });
    await sleep(500);
    results.push(await shotVisible(page, session, FILES.session, panel));

    await context.close();
  } finally {
    await t.close();
    await browser.close();
  }

  const dimensions = {};
  for (const result of results) {
    if (
      result.width !== result.cssWidth * DEVICE_SCALE_FACTOR ||
      result.height !== result.cssHeight * DEVICE_SCALE_FACTOR
    ) {
      throw new Error(
        `${result.fileName} pixel size ${result.width}x${result.height} is not ${DEVICE_SCALE_FACTOR}x CSS ${result.cssWidth}x${result.cssHeight}`
      );
    }
    dimensions[result.fileName] = {
      width: result.width,
      height: result.height,
    };
    const kb = (result.bytes / 1024).toFixed(1);
    console.log(
      `${result.fileName}: ${result.width}x${result.height} (${result.cssWidth}x${result.cssHeight} css) ${kb} KB${
        result.bytes > 300 * 1024 ? " (over 300KB)" : ""
      }`
    );
  }
  writeFileSync(META_PATH, JSON.stringify(dimensions, null, 2) + "\n");
  console.log(`wrote ${META_PATH}`);
}

async function main() {
  const external = process.env.HORUS_FRONTEND_URL;
  let startedHere = false;
  let frontendUrl = external;
  if (!frontendUrl) {
    const health = await doctor();
    if (!health.ok) {
      await up();
      startedHere = true;
      frontendUrl = urls(
        JSON.parse(
          readFileSync(path.join(ROOT, ".verify", "stack.json"), "utf8")
        )
      ).frontend;
    } else {
      frontendUrl = health.urls.frontend;
    }
  }
  try {
    await capture(frontendUrl);
  } finally {
    if (startedHere && process.env.HORUS_HELP_SCREENSHOTS_KEEP_UP !== "1") {
      await down();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
