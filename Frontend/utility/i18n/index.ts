export { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, type Locale } from "./locales";
export { type MessageKey } from "./messages";
export { translate, type TranslateVars } from "./translate";
export {
  readStoredLocale,
  writeStoredLocale,
  applyDocumentLang,
} from "./storage";
export { HELP_SECTIONS } from "./helpSections";
export {
  helpScreenshotBasenames,
  helpScreenshotCssDimensions,
  resolveHelpScreenshotSrc,
} from "./helpScreenshots";
