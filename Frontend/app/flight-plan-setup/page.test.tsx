import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import { suggestRoute } from "@/utility/api/ats";
import {
  exportScenario,
  hanedaTemplate,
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

const ERROR_CLASS = "text-[#b42318]";
const INFO_CLASS = "text-[#3f6212]";
const count = hanedaTemplate.aircraft.length;

async function renderPage() {
  const view = renderWithLocale(<FlightPlanSetupPage />);
  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith("/api/ats/airports");
  });
  return view;
}

describe("FlightPlanSetupPage", () => {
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

  it("renders ja by default, then en, keeping Controller and Operator links in English", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(
      screen.getByRole("button", { name: "シミュレーション開始" })
    ).toBeDisabled();
    expect(screen.getByRole("link", { name: "ホーム" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(
      screen.getByRole("button", { name: "Start simulation" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    for (const name of ["Controller", "Operator"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(loadAtsRoutesMock).toHaveBeenCalledTimes(1);
  });

  it("shows validation issues in the error color and does not start", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Haneda サンプル" }));
    expect(
      screen.getByText(
        translate("ja", "fps.status.loadedHanedaTemplate", { count })
      )
    ).toHaveClass(INFO_CLASS);

    await user.click(
      screen.getByRole("button", { name: "シミュレーション開始" })
    );
    const status = screen.getByText(/シミュレーションを開始できません。/);
    expect(status).toHaveClass(ERROR_CLASS);
    expect(status).toHaveTextContent(/経路が空です: .*JAL101/);
    expect(loadScenarioAndStartMock).not.toHaveBeenCalled();
  });

  it("starts a routed sample and redirects to /operator", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "経路付きサンプル" }));
    expect(
      await screen.findByText(
        new RegExp(`^${count} 機を提案経路付きで読み込みました`)
      )
    ).toHaveClass(INFO_CLASS);
    await user.click(
      screen.getByRole("button", { name: "シミュレーション開始" })
    );
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/operator");
    });
  });

  it("re-renders the loaded-routes status when the locale changes", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "経路付きサンプル" }));
    expect(
      await screen.findByText(
        new RegExp(`^${count} 機を提案経路付きで読み込みました`)
      )
    ).toHaveClass(INFO_CLASS);

    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(
      screen.getByText(
        new RegExp(`^Loaded ${count} aircraft with suggested routes`)
      )
    ).toHaveClass(INFO_CLASS);
    expect(
      screen.queryByText(/機を提案経路付きで読み込みました/)
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "日本語" }));
    expect(
      screen.getByText(new RegExp(`^${count} 機を提案経路付きで読み込みました`))
    ).toHaveClass(INFO_CLASS);
  });

  it("re-renders nested start-validation issues when the locale changes", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Haneda サンプル" }));
    await user.click(
      screen.getByRole("button", { name: "シミュレーション開始" })
    );
    expect(
      screen.getByText(/シミュレーションを開始できません。/)
    ).toHaveTextContent(/経路が空です: .*JAL101/);

    await user.click(screen.getByRole("button", { name: "EN" }));
    const status = screen.getByText(/Cannot start simulation\./);
    expect(status).toHaveClass(ERROR_CLASS);
    expect(status).toHaveTextContent(/Empty route: .*JAL101/);
    expect(
      screen.queryByText(/シミュレーションを開始できません。/)
    ).not.toBeInTheDocument();
  });

  it("re-renders a backend error wrapper while keeping the raw detail", async () => {
    const user = userEvent.setup();
    loadScenarioAndStartMock.mockResolvedValue({
      ok: false,
      message: "HTTP 500",
    });
    await renderPage();
    await user.click(screen.getByRole("button", { name: "経路付きサンプル" }));
    await screen.findByText(/提案経路付きで読み込みました/);
    await user.click(
      screen.getByRole("button", { name: "シミュレーション開始" })
    );
    expect(await screen.findByText("エラー: HTTP 500")).toHaveClass(
      ERROR_CLASS
    );

    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByText("Error: HTTP 500")).toHaveClass(ERROR_CLASS);
    expect(screen.queryByText("エラー: HTTP 500")).not.toBeInTheDocument();
  });

  it("lists O/D pairs without a suggestion in en", async () => {
    const user = userEvent.setup();
    suggestRouteMock.mockImplementation((origin) =>
      Promise.resolve(
        origin === "RJBB" ? { error: "x" } : { waypoints: ["KOITO"] }
      )
    );
    await renderPage();
    await user.click(screen.getByRole("button", { name: "EN" }));
    await user.click(
      screen.getByRole("button", { name: "Sample with routes" })
    );
    const status = await screen.findByText(/No suggestion for: /);
    expect(status).toHaveTextContent(/RJBB→/);
    expect(status).toHaveTextContent(/^Loaded \d+ aircraft, suggested routes/);
    expect(status).toHaveClass(INFO_CLASS);
  });

  it("shows a load failure from the backend in the error color", async () => {
    const user = userEvent.setup();
    loadScenarioAndStartMock.mockResolvedValue({
      ok: false,
      message: "HTTP 500",
    });
    await renderPage();
    await user.click(screen.getByRole("button", { name: "経路付きサンプル" }));
    await screen.findByText(/提案経路付きで読み込みました/);
    await user.click(
      screen.getByRole("button", { name: "シミュレーション開始" })
    );
    expect(await screen.findByText("エラー: HTTP 500")).toHaveClass(
      ERROR_CLASS
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("confirms deletion in the active locale", async () => {
    const user = userEvent.setup();
    const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(true);
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Haneda サンプル" }));
    const [firstDelete] = screen.getAllByRole("button", { name: "削除" });
    if (!firstDelete) throw new Error("expected a delete button");
    const callsign = hanedaTemplate.aircraft[0]?.flightPlan.callsign ?? "";
    await user.click(firstDelete);
    expect(confirmSpy).toHaveBeenCalledWith(`${callsign} を削除しますか？`);
    expect(screen.getByText(`${callsign} を削除しました`)).toHaveClass(
      INFO_CLASS
    );
  });

  it("re-translates the ATS data warning when the locale changes", async () => {
    loadAtsRoutesMock.mockRejectedValue(new Error("offline"));
    await renderPage();
    expect(
      await screen.findByText(/ATS 経路データを読み込めませんでした/)
    ).toHaveTextContent("Error: offline");
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByText(/Failed to load ATS route data/)).toHaveTextContent(
      "Error: offline"
    );
    expect(loadAtsRoutesMock).toHaveBeenCalledTimes(1);
  });

  it("imports weather, keeps it across edits, and exports the updated block", async () => {
    const user = userEvent.setup();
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
    await user.upload(
      fileInput as HTMLInputElement,
      new File([json], "scenario.json", { type: "application/json" })
    );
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

    await user.click(screen.getByTestId("fps-weather-cell-edit-0"));
    await user.clear(screen.getByTestId("fps-weather-cell-radius"));
    await user.type(screen.getByTestId("fps-weather-cell-radius"), "18");
    await user.click(screen.getByTestId("fps-weather-cell-save"));

    await user.click(screen.getByRole("button", { name: "書き出し" }));
    expect(exportScenarioMock).toHaveBeenCalled();
    const exported = exportScenarioMock.mock.calls[0]?.[0] as ScenarioJson;
    expect(exported.weather?.cells[0]?.radiusNm).toBe(18);
    expect(exported.weather?.cells[1]?.driftSpeedKt).toBe(20);
    expect(exported.weather?.windProfile).toHaveLength(2);
  });

  it.each([
    [
      { waypoints: ["KOITO", "BOKJO"] },
      /^JAL999 を RJTT に配置し、フィックス 2 個の経路を設定しました。/,
      INFO_CLASS,
    ],
    [
      { waypoints: [] },
      /^JAL999 を RJTT に配置しました。経路を提案できませんでした: 経路が見つかりません$/,
      ERROR_CLASS,
    ],
  ])("places a flight and reports %j", async (result, text, className) => {
    const user = userEvent.setup();
    suggestRouteMock.mockResolvedValue(result);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          { icaoCode: "RJAA", latitude: 35.7, longitude: 140.3 },
          { icaoCode: "RJTT", latitude: 35.5, longitude: 139.7 },
        ]),
    });
    await renderPage();
    await screen.findAllByPlaceholderText("ICAO・IATA・空港名");
    await user.type(screen.getByLabelText("コールサイン"), "jal999");
    await user.type(screen.getByLabelText("出発地"), "rjtt{Enter}");
    await user.type(screen.getByLabelText("目的地"), "rjaa{Enter}");
    await user.click(screen.getByRole("button", { name: "チャートに配置" }));
    expect(await screen.findByText(text)).toHaveClass(className);
  });
});
