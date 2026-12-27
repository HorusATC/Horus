import { DEFAULT_LOCALE, isLocale, LOCALE_STORAGE_KEY } from "./locales";

describe("locales", () => {
  it("keeps ja as the default locale storage key namespace", () => {
    expect(DEFAULT_LOCALE).toBe("ja");
    expect(LOCALE_STORAGE_KEY).toBe("horus.locale");
  });

  it("accepts only known locale codes", () => {
    expect(isLocale("ja")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale("")).toBe(false);
  });
});
