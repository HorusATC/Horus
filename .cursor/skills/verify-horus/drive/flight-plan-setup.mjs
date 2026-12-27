export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START TOKYO APPROACH/);
  const before = (await t.get("/api/aircraft/location/all")).map(
    (a) => a.callsign
  );
  await page.goto(t.frontend + "/flight-plan-setup", {
    waitUntil: "networkidle",
  });

  const heading = page.getByRole("heading", { level: 1 });
  const start = page.getByRole("button", {
    name: /シミュレーション開始|Start simulation/,
  });
  const readLanguage = async () => ({
    title: await heading.textContent(),
    start: await start.textContent(),
    controller: await page.getByRole("link", { name: "Controller" }).count(),
    operator: await page.getByRole("link", { name: "Operator" }).count(),
  });
  const ja = await readLanguage();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("heading", { name: "Plan the flight" }).waitFor();
  const en = await readLanguage();
  await page.getByRole("button", { name: "日本語" }).click();
  t.check(
    "language-switch",
    ja.title === "フライトを計画" &&
      ja.start === "シミュレーション開始" &&
      en.title === "Plan the flight" &&
      en.start === "Start simulation" &&
      [ja, en].every((l) => l.controller === 1 && l.operator === 1),
    JSON.stringify({ ja, en })
  );

  await page
    .getByRole("button", { name: /Sample with routes|経路付きサンプル/ })
    .click();
  const routed = page.getByRole("button", {
    name: /^JAL101\s*IMMEDIATE\s*RJBB → RJAA\s*ISPUM/,
  });
  await routed.waitFor();
  await routed.click();
  const routeHeading = page.getByRole("heading", {
    name: /^(経路|Route)$/,
  });
  await routeHeading.waitFor();
  await routeHeading.scrollIntoViewIfNeeded();
  t.check(
    "plan-lists-routes",
    (await page
      .getByText(/28 aircraft on this plan|この計画には 28 機/)
      .count()) === 1,
    "sample with routes lists 28 aircraft, JAL101 with waypoints"
  );
  await t.shot(page, "spec111-fps-ja");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("heading", { name: "Plan the flight" }).waitFor();
  await page
    .getByText(/Loaded \d+ aircraft with suggested routes/)
    .waitFor();
  const routeHeadingEn = page.getByRole("heading", {
    name: "Route",
    exact: true,
  });
  await routeHeadingEn.waitFor();
  await routeHeadingEn.scrollIntoViewIfNeeded();
  await t.shot(page, "spec111-fps-en");
  await page.getByRole("button", { name: "日本語" }).click();
  await t.shot(page, "plan");

  await start.click();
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
