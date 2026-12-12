const strip = async (page) => {
  const m = /STCA R (\d+) · W (\d+) · Sep (\d+) · pairs (\d+)/.exec(
    await page.locator("body").innerText()
  );
  return m ? m.slice(1).map(Number) : null;
};

export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START HANEDA/);
  await t.radar(page, "/operator");
  await page.getByRole("button", { name: "PAUSE" }).click();
  await t.sleep(2500);

  let ui;
  let api;
  const match = await t.poll(async () => {
    const s = await t.get("/api/conflict/statistics");
    api = [
      s.redConflictCount,
      s.whiteConflictCount,
      s.separationViolationCount,
      s.totalConflicts,
    ];
    ui = await strip(page);
    return ui && ui.join() === api.join();
  });
  t.check(
    "strip-matches-api",
    match && ui[3] > 0,
    `strip R/W/Sep/pairs ${ui} vs /api/conflict/statistics ${api}`
  );
  await t.shot(page, "strip");

  const inPair = (await t.get("/api/conflict/all")).flatMap((p) => [
    p.callsignA,
    p.callsignB,
  ]);
  const callsign = await t.pick(page, inPair);
  t.check(
    "select-aircraft-in-pair",
    callsign,
    `${callsign} selected by clicking the radar`
  );
  const rows = (await t.get(`/api/conflict/aircraft/${callsign}`)).length;
  const panel = page.getByTestId("selected-aircraft-conflicts-heading");
  const shown = await t.poll(async () =>
    new RegExp(`· ${rows}$`).test(((await panel.textContent()) ?? "").trim())
  );
  t.check(
    "selected-aircraft-pairs-match-api",
    shown,
    `${callsign} panel shows ${rows} pairs equal to /api/conflict/aircraft/${callsign}`
  );
  await t.shot(page, "selected-pairs");
}
