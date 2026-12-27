import type { Locale, MessageKey } from "@/utility/i18n";
import { translate } from "@/utility/i18n";

export type StatusVarValue =
  | string
  | number
  | StatusMessage
  | readonly StatusMessage[];

export type StatusMessage = {
  key: MessageKey;
  vars?: Readonly<Record<string, StatusVarValue>>;
};

export type SetupStatus = {
  error: boolean;
  lines: readonly StatusMessage[];
};

function withMessage(
  error: boolean,
  key: MessageKey,
  vars?: StatusMessage["vars"]
): SetupStatus {
  return vars == null
    ? { error, lines: [{ key }] }
    : { error, lines: [{ key, vars }] };
}

export function infoStatus(
  key: MessageKey,
  vars?: StatusMessage["vars"]
): SetupStatus {
  return withMessage(false, key, vars);
}

export function errorStatus(
  key: MessageKey,
  vars?: StatusMessage["vars"]
): SetupStatus {
  return withMessage(true, key, vars);
}

export function infoStatusLines(lines: readonly StatusMessage[]): SetupStatus {
  return { error: false, lines };
}

function isStatusMessageList(value: object): value is readonly StatusMessage[] {
  return Array.isArray(value);
}

function formatVar(locale: Locale, value: StatusVarValue): string | number {
  if (typeof value !== "object") {
    return value;
  }
  if (isStatusMessageList(value)) {
    return value.map((item) => formatStatusMessage(locale, item)).join("\n");
  }
  return formatStatusMessage(locale, value);
}

function formatStatusMessage(locale: Locale, message: StatusMessage): string {
  if (message.vars == null) {
    return translate(locale, message.key);
  }
  const vars: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(message.vars)) {
    vars[name] = formatVar(locale, value);
  }
  return translate(locale, message.key, vars);
}

export function formatSetupStatus(locale: Locale, status: SetupStatus): string {
  return status.lines
    .map((line) => formatStatusMessage(locale, line))
    .join("\n");
}
