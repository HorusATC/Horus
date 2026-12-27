import path from "node:path";
import { ROOT } from "../stack.mjs";

export default async function drive(t) {
  const page = await t.page();
  await page.goto(t.frontend + "/", { waitUntil: "networkidle" });
  const starters = page.getByRole("button", { name: /^START / });
  const names = await starters.evaluateAll((els) =>
    els.map((e) => e.textContent)
  );
  const advertised = await starters.evaluateAll((els) =>
    els.map((e) =>
      Number(
        /(\d+)\s*(?:aircraft|機)/.exec(
          e.nextElementSibling?.textContent ?? ""
        )?.[1]
      )
    )
  );
  await t.shot(page, "home");
  t.check(
    "samples-listed",
    names.length === 5 &&
      (await page.locator('input[type="file"]').count()) === 1,
    `${names.length} start buttons`
  );

  const counts = [];
  for (const [i, name] of names.entries()) {
    const list = await t.startFromHome(page, name);
    counts.push(list.length === advertised[i]);
    if (i === 0) {
      const rjtt = (await t.get("/api/atis")).find(
        (a) => a.airportIcao === "RJTT"
      );
      t.check(
        "arrival-atis-runway",
        rjtt.runwayInUse === "34L",
        `RJTT runway in use ${rjtt.runwayInUse}`
      );
      await t.shot(page, "arrival-controller");
      const lat = (l) =>
        JSON.stringify(
          l
            .map((a) => [a.callsign, a.position.latitude, a.position.longitude])
            .sort()
        );
      const first = lat(list);
      const moved = await t.poll(
        async () => lat(await t.get("/api/aircraft/location/all")) !== first,
        8000
      );
      t.check(
        "positions-move",
        moved,
        "aircraft positions changed within 8 s of start"
      );
    }
    await page.goto(t.frontend + "/", { waitUntil: "networkidle" });
  }
  t.check(
    "sample-count-matches-label",
    counts.every(Boolean),
    `advertised ${advertised.join("/")}`
  );

  await page
    .locator('input[type="file"]')
    .setInputFiles(
      path.join(ROOT, "Frontend/data/quickstart-departure-sample.json")
    );
  const uploaded = await t.poll(async () => {
    const list = await t.get("/api/aircraft/location/all");
    return list.length === 1 ? list : null;
  });
  t.check("json-upload", uploaded, "departure sample JSON loaded 1 aircraft");
  await t.shot(page, "after-upload");
}
