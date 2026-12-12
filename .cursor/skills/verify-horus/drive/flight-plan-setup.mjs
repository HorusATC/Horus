export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START TOKYO APPROACH/);
  const before = (await t.get("/api/aircraft/location/all")).map(
    (a) => a.callsign
  );
  await page.goto(t.frontend + "/flight-plan-setup", {
    waitUntil: "networkidle",
  });

  await page.getByRole("button", { name: "Sample with routes" }).click();
  const routed = page.getByRole("button", {
    name: /^JAL101 RJBB → RJAA ISPUM/,
  });
  await routed.waitFor();
  t.check(
    "plan-lists-routes",
    (await page.getByText("28 aircraft on this plan.").count()) === 1,
    "sample with routes lists 28 aircraft, JAL101 with waypoints"
  );
  await t.shot(page, "plan");

  await page.getByRole("button", { name: "Start simulation" }).click();
  await page.waitForURL(/\/operator/);
  const after = await t.poll(async () => {
    const list = await t.get("/api/aircraft/location/all");
    return list.length === 28 ? list : null;
  });
  t.check(
    "start-replaces-scenario",
    after && !after.some((a) => before.includes(a.callsign)),
    `backend aircraft ${before.length} → ${after?.length}`
  );
  t.check(
    "route-reaches-backend",
    after &&
      JSON.stringify(after.find((a) => a.callsign === "JAL101")).includes(
        "ISPUM"
      ),
    "JAL101 carries the planned fix ISPUM"
  );
}
