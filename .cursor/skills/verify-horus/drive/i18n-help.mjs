export default async function drive(t) {
  const page = await t.page();
  await page.goto(t.frontend + "/", { waitUntil: "networkidle" });
  const helpLink = page.getByRole("link", { name: /HOW TO USE|使い方/ });
  const ja = page.getByRole("button", { name: "日本語" });
  const en = page.getByRole("button", { name: "EN" });
  await t.shot(page, "home");
  t.check(
    "home-help-link",
    (await helpLink.count()) === 1 &&
      (await ja.count()) >= 1 &&
      (await en.count()) >= 1,
    "help link and language switcher on home"
  );

  await helpLink.click();
  await page.waitForURL("**/help");
  const backJa = page.getByRole("link", { name: /トップへ戻る|Back to home/ });
  const titleJa = page.getByRole("heading", { level: 1, name: "使い方" });
  const tocLinks = page.locator("nav ol a");
  await t.shot(page, "help-ja");
  t.check(
    "help-sections-ja",
    (await titleJa.count()) === 1 &&
      (await backJa.count()) === 1 &&
      (await tocLinks.count()) === 9,
    `ja help title/back/toc=${await tocLinks.count()}`
  );

  await page.getByRole("button", { name: "EN" }).click();
  const titleEn = page.getByRole("heading", { level: 1, name: "How to use" });
  const tocEn = page.getByRole("heading", { level: 2, name: "Contents" });
  await t.shot(page, "help-en");
  t.check(
    "help-sections-en",
    (await titleEn.count()) === 1 &&
      (await tocEn.count()) === 1 &&
      (await tocLinks.count()) === 9,
    "en help title and contents"
  );
}
