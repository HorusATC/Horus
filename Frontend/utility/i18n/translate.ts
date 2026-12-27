import type { Locale } from "./locales";
import { messagesByLocale, type MessageKey } from "./messages";

export type TranslateVars = Readonly<Record<string, string | number>>;

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: TranslateVars
): string {
  let text: string = messagesByLocale[locale][key];
  if (vars == null) {
    return text;
  }
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}
