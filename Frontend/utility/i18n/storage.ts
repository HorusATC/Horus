import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, type Locale } from "./locales";

type LangRoot = { lang: string };

export function readStoredLocale(storage: Storage): Locale {
  try {
    const raw = storage.getItem(LOCALE_STORAGE_KEY);
    switch (raw) {
      case "ja":
        return "ja";
      case "en":
        return "en";
      default:
        return DEFAULT_LOCALE;
    }
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function writeStoredLocale(locale: Locale, storage: Storage): boolean {
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale);
    return true;
  } catch {
    return false;
  }
}

export function applyDocumentLang(locale: Locale, root: LangRoot): void {
  root.lang = locale;
}
