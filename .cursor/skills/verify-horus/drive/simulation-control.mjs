const fingerprint = (list) =>
  JSON.stringify(
    list
      .map((a) => [a.callsign, a.position.latitude, a.position.longitude])
      .sort()
  );

export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START WITH SAMPLE/);
  await t.radar(page, "/operator");
  const read = async () =>
    fingerprint(await t.get("/api/aircraft/location/all"));

  await page.getByRole("button", { name: "PAUSE" }).click();
  await t.sleep(1500);
  const frozen = await read();
  await t.sleep(2500);
  t.check(
    "pause-freezes-positions",
    (await read()) === frozen,
    "positions identical 2.5 s apart while paused"
  );
  await t.shot(page, "paused");

  await page.getByRole("button", { name: "START SIMULATION" }).click();
  t.check(
    "start-resumes-motion",
    await t.poll(async () => (await read()) !== frozen, 8000),
    "positions changed after START SIMULATION"
  );

  await page.getByRole("button", { name: "4×", exact: true }).click();
  const fast = await t.poll(
    async () => (await t.get("/api/simulation/speed")).speedMultiplier === 4
  );
  await page.getByRole("button", { name: "1×", exact: true }).click();
  const normal = await t.poll(
    async () => (await t.get("/api/simulation/speed")).speedMultiplier === 1
  );
  t.check("time-scale-sets-speed", fast && normal, "speedMultiplier 4 then 1");
  await t.shot(page, "time-scale");
}
