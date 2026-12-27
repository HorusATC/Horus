import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import { suggestRoute } from "@/utility/api/ats";
import {
  exportScenario,
  loadScenarioAndStart,
  toScenarioJsonString,
} from "@/utility/api/scenario";
import { translate } from "@/utility/i18n";
import FlightPlanSetupPage from "./page";
import type { ScenarioJson } from "@/types/scenario";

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

describe("FlightPlanSetupPage weather", () => {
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

  it("imports weather, keeps it across edits, and exports the updated block", async () => {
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
      weather: {
        cells: [
          {
            latitude: 35.55,
            longitude: 139.78,
            radiusNm: 10,
            intensity: "MODERATE",
          },
          {
            latitude: 35.6,
            longitude: 139.9,
            radiusNm: 12,
            intensity: "HEAVY",
            driftSpeedKt: 20,
            driftHeadingDeg: 90,
          },
        ],
        windProfile: [
          { altitudeFt: 0, directionDeg: 270, speedKt: 10 },
          { altitudeFt: 10000, directionDeg: 250, speedKt: 30 },
        ],
      },
    };
    const json = toScenarioJsonString(scenario);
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

    await renderPage();
    const fileInput = document.querySelector(
      'input[type="file"][accept=".json,application/json"]'
    );
    expect(fileInput).toBeTruthy();
    if (fileInput === null) {
      throw new Error("file input missing");
    }
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      value: [new File([json], "scenario.json", { type: "application/json" })],
    });
    fireEvent.change(fileInput);
    expect(
      await screen.findByText(
        translate("ja", "fps.status.imported", { count: 1 })
      )
    ).toBeInTheDocument();
    expect(screen.getByTestId("fps-weather-cell-summary-1")).toHaveTextContent(
      /drift 20 kt/
    );
    expect(screen.getByTestId("fps-weather-wind-summary-1")).toHaveTextContent(
      "10000 ft"
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-0"));
    fireEvent.change(screen.getByTestId("fps-weather-cell-radius"), {
      target: { value: "18" },
    });
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));

    fireEvent.click(screen.getByRole("button", { name: "書き出し" }));
    expect(exportScenarioMock).toHaveBeenCalled();
    const exported = exportScenarioMock.mock.calls[0]?.[0] as ScenarioJson;
    expect(exported.weather?.cells[0]?.radiusNm).toBe(18);
    expect(exported.weather?.cells[1]?.driftSpeedKt).toBe(20);
    expect(exported.weather?.windProfile).toHaveLength(2);
  });
});
