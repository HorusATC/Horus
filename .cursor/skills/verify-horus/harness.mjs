import { mkdirSync } from "node:fs";
import path from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function makeTools({ feature, browser, urls, dir, record }) {
  mkdirSync(dir, { recursive: true });
  const pages = [];
  const t = {
    ...urls,
    sleep,
    check(id, ok, detail = "") {
      record({ feature, id, ok: Boolean(ok), detail: String(detail) });
      return Boolean(ok);
    },
    async get(route) {
      const res = await fetch(urls.frontend + route);
      return res.json();
    },
    async post(route, body) {
      const res = await fetch(urls.frontend + route, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return res.status;
    },
    async poll(fn, timeoutMs = 15_000) {
      const end = Date.now() + timeoutMs;
      for (;;) {
        const v = await fn();
        if (v) return v;
        if (Date.now() > end) return null;
        await sleep(300);
      }
    },
    async fill(locator, value) {
      for (let attempt = 0; attempt < 5; attempt++) {
        await locator.fill(value);
        await sleep(400);
        if ((await locator.inputValue()) === value) return;
      }
      throw new Error(`input did not keep "${value}" (page not hydrated?)`);
    },
    async page() {
      const ctx = await browser.newContext({
        viewport: { width: 1500, height: 950 },
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) =>
        record({
          feature,
          id: "no-uncaught-page-error",
          ok: false,
          detail: e.message,
        })
      );
      pages.push(ctx);
      return page;
    },
    async shot(page, name) {
      await page.screenshot({ path: path.join(dir, `${name}.png`) });
    },
    async startFromHome(page, buttonName) {
      await page.goto(urls.frontend + "/", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: buttonName }).click();
      await page.waitForURL(/\/controller/);
      return t.poll(async () => {
        const list = await t.get("/api/aircraft/location/all");
        return list.length > 0 ? list : null;
      });
    },
    async radar(page, route) {
      await page.goto(urls.frontend + route, { waitUntil: "domcontentloaded" });
      await page.getByTestId("radar-area").locator("canvas").first().waitFor();
      await sleep(1500);
    },
    async pick(page, callsigns) {
      const wanted = [callsigns].flat();
      const selected = page.getByTestId("selected-callsign");
      const box = await page.getByTestId("radar-area").boundingBox();
      for (let y = box.y + 20; y < box.y + box.height - 10; y += 20) {
        for (let x = box.x + 20; x < box.x + box.width - 10; x += 20) {
          await page.mouse.click(x, y);
          const now = await selected.textContent();
          if (wanted.includes(now)) return now;
        }
      }
      return null;
    },
    async close() {
      await Promise.all(pages.map((c) => c.close()));
    },
  };
  return t;
}
