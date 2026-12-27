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
  for (const name of Object.values(FILES)) {
    const stem = name.replace(/\.webp$/, "");
    for (const ext of [".webp", ".png"]) {
      const stale = path.join(OUT_DIR, stem + ext);
      if (existsSync(stale) && path.basename(stale) !== name) {
        rmSync(stale, { force: true });
      }
    }
  }
  for (const name of ["_probe.webp"]) {
    rmSync(path.join(OUT_DIR, name), { force: true });
  }
}

async function shotClip(page, fileName, clip) {
  const client = await page.context().newCDPSession(page);
  const { data } = await client.send("Page.captureScreenshot", {
    format: "webp",
    quality: WEBP_QUALITY,
    clip: {
      x: clip.x,
      y: clip.y,
      width: clip.width,
      height: clip.height,
      scale: 1,
    },
  });
  await client.detach();
  const out = path.join(OUT_DIR, fileName);
  writeFileSync(out, Buffer.from(data, "base64"));
  return {
    fileName,
    width: Math.round(clip.width),
    height: Math.round(clip.height),
    bytes: Buffer.from(data, "base64").length,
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

async function shotLocator(page, locator, fileName, maxHeight) {
  const target = typeof locator === "string" ? page.locator(locator) : locator;
  await target.first().waitFor({ state: "visible", timeout: 30_000 });
  await target.first().scrollIntoViewIfNeeded();
  await sleep(400);
  const box = await target.first().boundingBox();
  if (!box) throw new Error(`missing box for ${fileName}`);
  const height =
    maxHeight === undefined ? box.height : Math.min(box.height, maxHeight);
  return shotClip(page, fileName, {
    x: box.x,
    y: box.y,
    width: box.width,
    height,
  });
}

async function clickLocale(page, locale) {
  const name = locale === "ja" ? "日本語" : "EN";
  await page.getByRole("button", { name, exact: true }).click();
  await sleep(300);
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
    const page = await browser.newPage({ viewport: VIEWPORT });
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
      await shotLocator(page, '[data-testid="radar-area"]', FILES.radar)
    );

    const memo = page
      .locator("h3", { hasText: "INSTRUCTION MEMO" })
      .locator("..");
    results.push(await shotLocator(page, memo, FILES.instruction));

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
    await sleep(2500);
    results.push(
      await shotLocator(page, '[data-testid="radar-area"]', FILES.weather)
    );

    await page.goto(frontendUrl + "/operator", {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("radar-area").locator("canvas").first().waitFor();
    await sleep(1500);
    const panel = page.locator(".controlPanel");
    await panel.getByTestId("auto-spawn-panel").scrollIntoViewIfNeeded();
    await sleep(400);
    results.push(
      await shotLocator(page, panel, FILES.operator, VIEWPORT.height - 40)
    );

    const session = page.getByTestId("session-recording-panel");
    await session.scrollIntoViewIfNeeded();
    await session.getByRole("button", { name: /^WEATHER ALERTS/ }).click();
    await sleep(800);
    results.push(await shotLocator(page, session, FILES.session));

    await page.close();
  } finally {
    await t.close();
    await browser.close();
  }

  const dimensions = {};
  for (const result of results) {
    dimensions[result.fileName] = {
      width: result.width,
      height: result.height,
    };
    const kb = (result.bytes / 1024).toFixed(1);
    console.log(
      `${result.fileName}: ${result.width}x${result.height} ${kb} KB${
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
