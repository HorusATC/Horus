import { downloadBlob } from "@/utility/browser/downloadBlob";
import {
  isRewriteUnreachable,
  parseSessionReport,
  parseSessionSummary,
  sessionDownloadFilename,
  sessionReportFilename,
  SESSION_DOWNLOAD_TIMEOUT_MS,
  SESSION_SUMMARY_TIMEOUT_MS,
  type DownloadableSessionResource,
  type ParsedSession,
  type ParsedSessionReport,
  type SessionDownloadFailure,
  type SessionFetchFailure,
} from "@/utility/session/sessionRecording";

async function classifyHttpFailure(
  response: Response
): Promise<SessionFetchFailure> {
  const body = await response.text();
  if (isRewriteUnreachable(response.status, body)) {
    return { reason: "unreachable" };
  }
  return { reason: "http-error", status: response.status };
}

export function readJsonUnknown(
  text: string
): { kind: "ok"; value: unknown } | { kind: "error" } {
  try {
    return { kind: "ok", value: JSON.parse(text) };
  } catch {
    return { kind: "error" };
  }
}

export async function fetchSessionSummary(
  externalSignal?: AbortSignal
): Promise<
  | { kind: "ok"; session: ParsedSession }
  | { kind: "error"; failure: SessionFetchFailure }
> {
  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort();
  };
  if (externalSignal !== undefined) {
    if (externalSignal.aborted) {
      return { kind: "error", failure: { reason: "unreachable" } };
    }
    externalSignal.addEventListener("abort", onExternalAbort);
  }
  const timeoutId = setTimeout(
    () => controller.abort(),
    SESSION_SUMMARY_TIMEOUT_MS
  );
  try {
    const response = await fetch("/api/session/summary", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", failure: await classifyHttpFailure(response) };
    }
    const bodyText = await response.text();
    const parsed = readJsonUnknown(bodyText);
    // Stryker disable next-line ConditionalExpression,StringLiteral,BlockStatement: error kind still becomes invalid-response via undefined parse
    if (parsed.kind === "error") {
      return { kind: "error", failure: { reason: "invalid-response" } };
    }
    const session = parseSessionSummary(parsed.value);
    if (session === null) {
      return { kind: "error", failure: { reason: "invalid-response" } };
    }
    return { kind: "ok", session };
  } catch {
    // Stryker disable BlockStatement: perTest coverage omits exception tests that require this return
    return { kind: "error", failure: { reason: "unreachable" } };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function downloadSessionResource(
  resource: DownloadableSessionResource
): Promise<
  { kind: "ok" } | { kind: "error"; failure: SessionDownloadFailure }
> {
  const summaryResult = await fetchSessionSummary();
  if (summaryResult.kind === "error") {
    return summaryResult;
  }
  if (summaryResult.session.kind === "no-session") {
    return { kind: "error", failure: { reason: "no-session" } };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    SESSION_DOWNLOAD_TIMEOUT_MS
  );
  try {
    const response = await fetch(`/api/session/${resource}`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", failure: await classifyHttpFailure(response) };
    }
    const blob = await response.blob();
    downloadBlob(
      blob,
      sessionDownloadFilename(summaryResult.session.summary, resource)
    );
    return { kind: "ok" };
  } catch {
    // Stryker disable BlockStatement: perTest coverage omits exception tests that require this return
    return { kind: "error", failure: { reason: "unreachable" } };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchSessionReport(
  externalSignal?: AbortSignal
): Promise<
  | { kind: "ok"; session: ParsedSessionReport }
  | { kind: "error"; failure: SessionFetchFailure }
> {
  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort();
  };
  if (externalSignal !== undefined) {
    if (externalSignal.aborted) {
      return { kind: "error", failure: { reason: "unreachable" } };
    }
    externalSignal.addEventListener("abort", onExternalAbort);
  }
  const timeoutId = setTimeout(
    () => controller.abort(),
    SESSION_SUMMARY_TIMEOUT_MS
  );
  try {
    const response = await fetch("/api/session/report", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", failure: await classifyHttpFailure(response) };
    }
    const bodyText = await response.text();
    let result:
      | { kind: "ok"; session: ParsedSessionReport }
      | { kind: "error"; failure: SessionFetchFailure };
    try {
      const value: unknown = JSON.parse(bodyText);
      const session = parseSessionReport(value);
      if (session === null) {
        result = { kind: "error", failure: { reason: "invalid-response" } };
      } else {
        result = { kind: "ok", session };
      }
    } catch {
      result = { kind: "error", failure: { reason: "invalid-response" } };
    }
    return result;
  } catch {
    return { kind: "error", failure: { reason: "unreachable" } };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchSessionEventsText(
  externalSignal?: AbortSignal
): Promise<
  { kind: "ok"; text: string } | { kind: "error"; failure: SessionFetchFailure }
> {
  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort();
  };
  if (externalSignal !== undefined) {
    if (externalSignal.aborted) {
      return { kind: "error", failure: { reason: "unreachable" } };
    }
    externalSignal.addEventListener("abort", onExternalAbort);
  }
  const timeoutId = setTimeout(
    () => controller.abort(),
    SESSION_SUMMARY_TIMEOUT_MS
  );
  try {
    const response = await fetch("/api/session/events.jsonl", {
      method: "GET",
      headers: { Accept: "application/x-ndjson, application/json, text/plain" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", failure: await classifyHttpFailure(response) };
    }
    const text = await response.text();
    return { kind: "ok", text };
  } catch {
    return { kind: "error", failure: { reason: "unreachable" } };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function downloadSessionReport(): Promise<
  { kind: "ok" } | { kind: "error"; failure: SessionDownloadFailure }
> {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    SESSION_DOWNLOAD_TIMEOUT_MS
  );
  try {
    const response = await fetch("/api/session/report", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", failure: await classifyHttpFailure(response) };
    }
    const bodyText = await response.text();
    let session: ParsedSessionReport;
    try {
      const value: unknown = JSON.parse(bodyText);
      const parsed = parseSessionReport(value);
      if (parsed === null) {
        return { kind: "error", failure: { reason: "invalid-response" } };
      }
      session = parsed;
    } catch {
      return { kind: "error", failure: { reason: "invalid-response" } };
    }
    if (session.kind === "no-session") {
      return { kind: "error", failure: { reason: "no-session" } };
    }
    downloadBlob(
      new Blob([bodyText], { type: "application/json" }),
      sessionReportFilename(session.report)
    );
    return { kind: "ok" };
  } catch {
    return { kind: "error", failure: { reason: "unreachable" } };
  } finally {
    clearTimeout(timeoutId);
  }
}
