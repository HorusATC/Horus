import {
  applyDocumentLang,
  readStoredLocale,
  writeStoredLocale,
} from "./storage";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY } from "./locales";

function throwingStorage(method: "getItem" | "setItem"): Storage {
  return {
    getItem: (key: string) => {
      if (method === "getItem") {
        throw new Error("get blocked");
      }
      return localStorage.getItem(key);
    },
    setItem: (key: string, value: string) => {
      if (method === "setItem") {
        throw new Error("set blocked");
      }
      localStorage.setItem(key, value);
    },
    removeItem: (key: string) => localStorage.removeItem(key),
    clear: () => localStorage.clear(),
    key: (index: number) => localStorage.key(index),
    get length() {
      return localStorage.length;
    },
  };
}

describe("locale storage helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "ja";
  });

  it("defaults to ja when nothing is stored", () => {
    expect(readStoredLocale(localStorage)).toBe(DEFAULT_LOCALE);
  });

  it("reads a valid stored locale", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    expect(readStoredLocale(localStorage)).toBe("en");
    localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
    expect(readStoredLocale(localStorage)).toBe("ja");
  });

  it("ignores an invalid stored value", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "fr");
    expect(readStoredLocale(localStorage)).toBe(DEFAULT_LOCALE);
  });

  it("ignores a null getItem result explicitly", () => {
    const storage: Storage = {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    };
    expect(readStoredLocale(storage)).toBe(DEFAULT_LOCALE);
  });

  it("returns default when getItem throws", () => {
    expect(readStoredLocale(throwingStorage("getItem"))).toBe(DEFAULT_LOCALE);
  });

  it("persists locale writes and reports success", () => {
    expect(writeStoredLocale("en", localStorage)).toBe(true);
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
  });

  it("reports failure when setItem throws", () => {
    expect(writeStoredLocale("en", throwingStorage("setItem"))).toBe(false);
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
  });

  it("updates an injected lang root", () => {
    const root = { lang: "xx" };
    applyDocumentLang("en", root);
    expect(root.lang).toBe("en");
    applyDocumentLang("ja", root);
    expect(root.lang).toBe("ja");
  });
});
