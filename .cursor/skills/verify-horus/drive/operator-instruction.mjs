const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

export default async function drive(t) {
  const page = await t.page();
  await t.startFromHome(page, /^START WITH SAMPLE/);
  await t.radar(page, "/operator");
  await page.getByRole("button", { name: "PAUSE" }).click();
  const callsign = "JAL505";
  t.check(
    "select-aircraft",
    (await t.pick(page, callsign)) === callsign,
    `${callsign} selected by clicking the radar`
  );

  const before = (await t.get("/api/aircraft/location/all")).find(
    (a) => a.callsign === callsign
  );
  const altitude = page.getByRole("textbox", { name: "Altitude", exact: true });
  const speed = page.getByRole("textbox", { name: "Speed (GS)", exact: true });
  const heading = page.getByRole("textbox", { name: "Heading", exact: true });
  t.check(
    "panel-prefilled-from-api",
    (await altitude.inputValue()) ===
      String(before.instructedVector.altitude) &&
      (await speed.inputValue()) ===
        String(before.instructedVector.groundSpeed),
    `altitude ${await altitude.inputValue()} speed ${await speed.inputValue()}`
  );

  const target = Math.round((before.vector.heading + 90) % 360);
  await t.fill(altitude, "12000");
  await t.fill(speed, "250");
  await t.fill(heading, String(target));
  await t.shot(page, "before-execute");
  await page.getByRole("button", { name: "EXECUTE COMMAND" }).click();
  const sent = await t.poll(async () => {
    const a = (await t.get("/api/aircraft/location/all")).find(
      (x) => x.callsign === callsign
    );
    const v = a.instructedVector;
    return (
      v.altitude === 12000 && v.groundSpeed === 250 && v.heading === target
    );
  });
  t.check(
    "execute-updates-instruction",
    sent,
    `instructed 12000 ft / 250 kt / ${target}°`
  );
  await t.shot(page, "after-execute");

  await page.getByRole("button", { name: "START SIMULATION" }).click();
  const turned = await t.poll(async () => {
    const a = (await t.get("/api/aircraft/location/all")).find(
      (x) => x.callsign === callsign
    );
    return (
      angleDiff(a.vector.heading, target) <
      angleDiff(before.vector.heading, target) - 1
    );
  }, 30_000);
  t.check(
    "heading-turns-toward-instruction",
    turned,
    `heading moves from ${before.vector.heading}° toward ${target}°`
  );
  await t.shot(page, "turning");
}
