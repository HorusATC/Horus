import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import { suggestRoute } from "@/utility/api/ats";
import {
  exportScenario,
  hanedaTemplate,
  loadScenarioAndStart,
} from "@/utility/api/scenario";
import { translate } from "@/utility/i18n";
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
jest.mock("@/components/flight-plan-setup", () => {
  const actual = jest.requireActual<
    typeof import("@/components/flight-plan-setup")
  >("@/components/flight-plan-setup");
  return {
    ...actual,
    WeatherEditor: () => null,
  };
});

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
