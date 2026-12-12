const rjtt = async (t) =>
  (await t.get("/api/atis")).find((a) => a.airportIcao === "RJTT");

export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START WITH SAMPLE/);
  await page.goto(t.frontend + "/controller", { waitUntil: "networkidle" });
  const before = await rjtt(t);

  await page
    .getByRole("combobox", { name: "Runway in use" })
    .selectOption("16R");
  const runway = await t.poll(
    async () => (await rjtt(t)).runwayInUse === "16R"
  );
  await page.getByText(/INFO \w · RWY 16R/).waitFor();
  const afterRunway = await rjtt(t);
  t.check(
    "controller-sets-runway",
    runway && afterRunway.revision > before.revision,
    `runway ${before.runwayInUse} → ${afterRunway.runwayInUse}, revision ${before.revision} → ${afterRunway.revision}`
  );

  await t.fill(
    page.getByRole("textbox", { name: "Wind direction degrees" }),
    "160"
  );
  await t.fill(page.getByRole("textbox", { name: "Wind speed knots" }), "12");
  await page.getByRole("button", { name: "Apply wind" }).click();
  const wind = await t.poll(async () => (await rjtt(t)).windAvailable === true);
  const atis = await rjtt(t);
  t.check(
    "controller-sets-wind",
    wind && /160/.test(atis.text) && /12/.test(atis.text),
    atis.text.replace(/\n/g, " ")
  );
  await t.shot(page, "controller");

  const operator = await t.page();
  await operator.goto(t.frontend + "/operator", { waitUntil: "networkidle" });
  const text = await operator.locator("body").innerText();
  t.check(
    "operator-sees-atis",
    /RWY 16R/.test(text) && /160/.test(text),
    "operator ATIS shows RWY 16R and wind 160"
  );
  const editable =
    (await operator.getByRole("combobox", { name: "Runway in use" }).count()) +
    (await operator.getByRole("button", { name: "Apply wind" }).count());
  t.check(
    "operator-atis-read-only",
    editable === 0,
    "no runway select or Apply wind on /operator"
  );
  await t.shot(operator, "operator");
}
