import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import { suggestRoute } from "@/utility/api/ats";
import {
  exportScenario,
  loadScenarioAndStart,
  parseScenarioJson,
  toScenarioJsonString,
} from "@/utility/api/scenario";
import { translate } from "@/utility/i18n";
import { templatesForAutoSpawnSet } from "@/utility/scenario/autoSpawnTemplates";
import type { ScenarioJson } from "@/types/scenario";
import FlightPlanSetupPage from "./page";

const push = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
jest.mock("@/utility/AtsRouteManager/atsRoutesLoader");
jest.mock("@/utility/api/ats");
jest.mock("@/utility/api/scenario", () => ({
  ...jest.requireActual<typeof import("@/utility/api/scenario")>(
    "@/utility/api/scenario"
  ),
  loadScenarioAndStart: jest.fn(),
  exportScenario: jest.fn(),
}));

const loadAtsRoutesMock = jest.mocked(loadAtsRoutes);
const suggestRouteMock = jest.mocked(suggestRoute);
const loadScenarioAndStartMock = jest.mocked(loadScenarioAndStart);
const exportScenarioMock = jest.mocked(exportScenario);

async function renderPage() {
  const view = renderWithLocale(<FlightPlanSetupPage />);
  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith("/api/ats/airports");
  });
  return view;
}

function importJson(json: string) {
  const fileInput = document.querySelector(
    'input[type="file"][accept=".json,application/json"]'
  );
  expect(fileInput).toBeTruthy();
  if (fileInput === null) {
    throw new Error("file input missing");
  }
  class MockFileReader {
    result: string | null = null;
    onload: ((event: ProgressEvent<FileReader>) => void) | null = null;
    readAsText() {
      this.result = json;
      this.onload?.({} as ProgressEvent<FileReader>);
    }
  }
  Object.defineProperty(window, "FileReader", {
    writable: true,
    value: MockFileReader,
  });
  Object.defineProperty(fileInput, "files", {
    configurable: true,
    value: [new File([json], "scenario.json", { type: "application/json" })],
  });
  fireEvent.change(fileInput);
}

describe("FlightPlanSetupPage autoSpawn", () => {
  beforeEach(() => {
    localStorage.clear();
    push.mockReset();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve([]) });
    loadAtsRoutesMock.mockReset().mockResolvedValue({
      waypoints: [],
      radioNavigationAids: [],
      atsLowerRoutes: [],
      rnavRoutes: [],
      japanOutline: [],
    });
    suggestRouteMock.mockReset().mockResolvedValue({ waypoints: ["KOITO"] });
    loadScenarioAndStartMock
      .mockReset()
      .mockResolvedValue({ ok: true, message: "Scenario loaded" });
    exportScenarioMock.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps autoSpawn omitted when disable is fired while already off", async () => {
    const scenario: ScenarioJson = {
      aircraft: [
        {
          flightPlan: {
            callsign: "JAL101",
            departureAirport: "RJTT",
            arrivalAirport: "RJAA",
            cruiseAltitude: 31000,
            cruiseSpeed: 450,
            route: [{ fix: "KOITO", action: "CONTINUE" }],
          },
          initialPosition: {
            latitude: 35.5,
            longitude: 139.8,
            altitude: 31000,
            heading: 90,
            groundSpeed: 450,
            verticalSpeed: 0,
          },
        },
      ],
    };
    await renderPage();
    importJson(toScenarioJsonString(scenario));
    expect(
      await screen.findByText(
        translate("ja", "fps.status.imported", { count: 1 })
      )
    ).toBeInTheDocument();
    expect(screen.getByTestId("fps-auto-spawn-enabled")).not.toBeChecked();

    fireEvent.change(screen.getByTestId("fps-auto-spawn-enabled"), {
      target: { checked: false },
    });
    fireEvent.click(screen.getByRole("button", { name: "書き出し" }));
    expect(exportScenarioMock).toHaveBeenCalled();
    const exported = exportScenarioMock.mock.calls[0]?.[0] as ScenarioJson;
    expect(exported.autoSpawn).toBeUndefined();
    expect(toScenarioJsonString(exported).includes('"autoSpawn"')).toBe(false);
  });

  it("adds autoSpawn to exported JSON when enabled and removes it when disabled", async () => {
    const scenario: ScenarioJson = {
      aircraft: [
        {
          flightPlan: {
            callsign: "JAL101",
            departureAirport: "RJTT",
            arrivalAirport: "RJAA",
            cruiseAltitude: 31000,
            cruiseSpeed: 450,
            route: [{ fix: "KOITO", action: "CONTINUE" }],
          },
          initialPosition: {
            latitude: 35.5,
            longitude: 139.8,
            altitude: 31000,
            heading: 90,
            groundSpeed: 450,
            verticalSpeed: 0,
          },
        },
      ],
    };
    await renderPage();
    importJson(toScenarioJsonString(scenario));
    expect(
      await screen.findByText(
        translate("ja", "fps.status.imported", { count: 1 })
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    fireEvent.click(screen.getByRole("button", { name: "書き出し" }));
    expect(exportScenarioMock).toHaveBeenCalled();
    const enabledExport = exportScenarioMock.mock.calls[0]?.[0] as ScenarioJson;
    expect(enabledExport.autoSpawn).toBeDefined();
    expect(enabledExport.autoSpawn?.intervalSeconds).toBe(60);
    expect(
      parseScenarioJson(toScenarioJsonString(enabledExport)).autoSpawn
    ).toEqual(enabledExport.autoSpawn);

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    fireEvent.click(screen.getByRole("button", { name: "書き出し" }));
    const disabledExport = exportScenarioMock.mock
      .calls[1]?.[0] as ScenarioJson;
    expect(disabledExport.autoSpawn).toBeUndefined();
    expect(toScenarioJsonString(disabledExport).includes('"autoSpawn"')).toBe(
      false
    );
  });

  it("imports a scenario with autoSpawn and shows the section enabled", async () => {
    const scenario: ScenarioJson = {
      aircraft: [
        {
          flightPlan: {
            callsign: "JAL101",
            departureAirport: "RJTT",
            arrivalAirport: "RJAA",
            cruiseAltitude: 31000,
            cruiseSpeed: 450,
            route: [{ fix: "KOITO", action: "CONTINUE" }],
          },
          initialPosition: {
            latitude: 35.5,
            longitude: 139.8,
            altitude: 31000,
            heading: 90,
            groundSpeed: 450,
            verticalSpeed: 0,
          },
        },
      ],
      autoSpawn: {
        intervalSeconds: 30,
        maxAircraft: 20,
        templates: templatesForAutoSpawnSet(
          "rjtt-star-arrivals-and-vamos-departures"
        ),
        templateWeights: [2, 1, 1, 1, 1, 1],
      },
    };
    const json = toScenarioJsonString(scenario);
    await renderPage();
    importJson(json);
    expect(
      await screen.findByText(
        translate("ja", "fps.status.imported", { count: 1 })
      )
    ).toBeInTheDocument();
    expect(screen.getByTestId("fps-auto-spawn-enabled")).toBeChecked();
    expect(screen.getByTestId("fps-auto-spawn-difficulty")).toHaveValue("HARD");
    expect(screen.getByTestId("fps-auto-spawn-template-set")).toHaveValue(
      "rjtt-star-arrivals-and-vamos-departures"
    );
    expect(screen.getByTestId("fps-auto-spawn-weight-0")).toHaveValue("2");

    fireEvent.click(screen.getByRole("button", { name: "書き出し" }));
    const exported = exportScenarioMock.mock.calls.at(-1)?.[0] as ScenarioJson;
    expect(exported.autoSpawn?.intervalSeconds).toBe(30);
    expect(exported.autoSpawn?.templateWeights?.[0]).toBe(2);
    expect(parseScenarioJson(toScenarioJsonString(exported)).autoSpawn).toEqual(
      exported.autoSpawn
    );
  });
});
