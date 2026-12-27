import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LanguageSwitcher } from "@/components/languageSwitcher";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import type { ScenarioAircraft } from "@/types/scenario";
import { RoutePreviewMap } from "./RoutePreviewMap";

const aircraft: ScenarioAircraft = {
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
    longitude: 139.7,
    altitude: 31000,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

const airportPositions = new Map([
  ["RJTT", { latitude: 35.5, longitude: 139.7 }],
  ["RJAA", { latitude: 35.7, longitude: 140.3 }],
]);

describe("RoutePreviewMap", () => {
  const fillText = jest.fn();
  const drawnTexts = () => fillText.mock.calls.map(([text]) => String(text));

  beforeEach(() => {
    localStorage.clear();
    fillText.mockReset();
    const context = {
      fillText,
      setTransform: jest.fn(),
      fillRect: jest.fn(),
      beginPath: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      arc: jest.fn(),
      fill: jest.fn(),
      stroke: jest.fn(),
    };
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(context as unknown as RenderingContext);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("redraws the empty-state canvas text when the locale changes", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <>
        <LanguageSwitcher />
        <RoutePreviewMap
          selectedAircraft={null}
          waypoints={[]}
          radioNavAids={[]}
        />
      </>
    );
    expect(drawnTexts()).toContain("機体を選択すると経路を表示します");

    fillText.mockClear();
    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(drawnTexts()).toEqual([
      "Select an aircraft to preview route",
      "(table row or callsign in an expanded O/D group)",
    ]);
  });

  it("names the missing fixes when the route cannot be drawn", () => {
    renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
      />
    );
    expect(drawnTexts()).toEqual([
      "JAL101: ウェイポイントが見つかりません",
      "未検出: RJTT, KOITO, RJAA",
    ]);
  });

  it("keeps Now, fix names, and RNAV in English in ja", () => {
    renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
      />
    );
    expect(drawnTexts()).toEqual(["RJTT", "RJAA", "Now"]);
    expect(screen.getByLabelText("RNAV")).toBeInTheDocument();
    expect(screen.getByText(/開始位置（矢印は針路）/)).toBeInTheDocument();
  });

  it("sends a localized info status when no fix is near the click", () => {
    const onPickHint = jest.fn();
    const { container } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        onPickRoute={jest.fn()}
        onPickHint={onPickHint}
      />
    );
    const canvas = container.querySelector("canvas");
    if (!canvas) throw new Error("expected a canvas");
    fireEvent.click(canvas, { clientX: 300, clientY: 200 });
    expect(onPickHint).toHaveBeenCalledWith({
      text: expect.stringMatching(
        /km 以内にウェイポイント・NAVAID・空港がありません$/
      ) as string,
      error: false,
    });
  });
});
