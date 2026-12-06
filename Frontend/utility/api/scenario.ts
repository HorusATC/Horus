import type { ScenarioJson } from "@/types/scenario";
import hanedaTemplateJson from "@/data/haneda-template.json";

function isScenarioLike(x: unknown): x is { aircraft: unknown[] } {
  if (x === null || typeof x !== "object") {
    return false;
  }
  return Array.isArray((x as Record<string, unknown>).aircraft);
}

function assertScenarioJson(value: unknown): asserts value is ScenarioJson {
  if (!isScenarioLike(value)) {
    throw new Error("Invalid scenario: missing aircraft array");
  }
  for (const a of value.aircraft) {
    if (a === null || typeof a !== "object") {
      throw new Error(
        "Invalid aircraft: each must have flightPlan and initialPosition"
      );
    }
    const ac = a as Record<string, unknown>;
    const fp = ac.flightPlan;
    if (
      fp === null ||
      typeof fp !== "object" ||
      typeof (fp as Record<string, unknown>).callsign !== "string" ||
      ac.initialPosition === undefined ||
      ac.initialPosition === null
    ) {
      throw new Error(
        "Invalid aircraft: each must have flightPlan and initialPosition"
      );
    }
  }
}

export function scenarioFromUnknown(value: unknown): ScenarioJson {
  assertScenarioJson(value);
  return value;
}

export const hanedaTemplate: ScenarioJson =
  scenarioFromUnknown(hanedaTemplateJson);

export function toScenarioJsonString(
  scenario: ScenarioJson,
  pretty = true
): string {
  return JSON.stringify(scenario, null, pretty ? 2 : 0);
}

export function getExportFilename(
  scenario: ScenarioJson,
  timestamp = Date.now()
): string {
  const base = `scenario-${scenario.scenarioName ?? "export"}-${timestamp}.json`;
  return base.replace(/\s+/g, "-");
}

export function exportScenario(scenario: ScenarioJson): void {
  const json = toScenarioJsonString(scenario);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = getExportFilename(scenario);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseScenarioJson(json: string): ScenarioJson {
  return scenarioFromUnknown(JSON.parse(json) as unknown);
}

export async function loadScenarioAndStart(
  scenario: ScenarioJson
): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetch("/api/scenario/load", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(scenario),
    });
    if (!response.ok) {
      const text = await response.text();
      const parsed = parseJsonMessage(text);
      return {
        ok: false,
        message: parsed ?? (text || `HTTP ${response.status}`),
      };
    }
    // 成功時の body（success, scenarioName, aircraftCount 等）は意図的に未解析。
    // 将来的に scenarioName/aircraftCount を表示する場合は body を読むよう変更する。
    return { ok: true, message: "Scenario loaded" };
  } catch (e) {
    return { ok: false, message: String(e) };
  }
}

// 4xx/5xx レスポンス body から message を抽出。loadScenarioAndStart のテストで間接的にカバー。
// 他箇所で再利用する場合は export を検討。
function parseJsonMessage(text: string): string | null {
  if (!text?.trim()) return null;
  try {
    const obj = JSON.parse(text) as unknown;
    if (obj && typeof obj === "object" && "message" in obj) {
      const m = (obj as { message: unknown }).message;
      if (typeof m === "string") return m;
    }
  } catch {
    /* ignore */
  }
  return null;
}
