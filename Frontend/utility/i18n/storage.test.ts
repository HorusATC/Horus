import {
  applyDocumentLang,
  readStoredLocale,
  writeStoredLocale,
} from "./storage";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY } from "./locales";

describe("locale storage helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "ja";
  });

  it("defaults to ja when nothing is stored", () => {
    expect(readStoredLocale()).toBe(DEFAULT_LOCALE);
  });

  it("reads a valid stored locale", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    expect(readStoredLocale()).toBe("en");
  });

  it("ignores an invalid stored value", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "fr");
    expect(readStoredLocale()).toBe(DEFAULT_LOCALE);
  });

  it("persists locale writes", () => {
    writeStoredLocale("en");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
  });

  it("updates document.documentElement.lang", () => {
    applyDocumentLang("en");
    expect(document.documentElement.lang).toBe("en");
    applyDocumentLang("ja");
    expect(document.documentElement.lang).toBe("ja");
  });
});
