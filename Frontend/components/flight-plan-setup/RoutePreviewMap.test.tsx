import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LanguageSwitcher } from "@/components/languageSwitcher";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import type { ScenarioAircraft } from "@/types/scenario";
import type { WeatherCell } from "@/utility/api/weather";
import {
  computeBounds,
  toCanvas,
} from "@/utility/flightPlanSetup/routePreviewGeometry";
import { drawRoutePreviewWeatherCells } from "@/utility/flightPlanSetup/routePreviewWeatherDraw";
import { isPointerInsideWeatherCellCircle } from "@/utility/flightPlanSetup/weatherCellPlacement";
import { RoutePreviewMap } from "./RoutePreviewMap";

jest.mock("@/utility/flightPlanSetup/routePreviewWeatherDraw", () => ({
  drawRoutePreviewWeatherCells: jest.fn(),
}));

jest.mock("@/utility/flightPlanSetup/weatherCellPlacement", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/flightPlanSetup/weatherCellPlacement")
  >("@/utility/flightPlanSetup/weatherCellPlacement");
  return {
    ...actual,
    isPointerInsideWeatherCellCircle: jest.fn(
      actual.isPointerInsideWeatherCellCircle
    ),
  };
});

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
  ["KOITO", { latitude: 35.6, longitude: 140.0 }],
]);

const weatherCells: WeatherCell[] = [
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
];

describe("RoutePreviewMap", () => {
  const fillText = jest.fn();
  const arc = jest.fn();
  const stroke = jest.fn();
  const moveTo = jest.fn();
  const lineTo = jest.fn();
  const fill = jest.fn();
  const fillRect = jest.fn();
  const beginPath = jest.fn();
  const setTransform = jest.fn();
  const drawnTexts = () => fillText.mock.calls.map(([text]) => String(text));

  function mockCanvasContext() {
    return {
      fillText,
      setTransform,
      fillRect,
      beginPath,
      moveTo,
      lineTo,
      arc,
      fill,
      stroke,
      globalAlpha: 1,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      font: "",
      textAlign: "left" as CanvasTextAlign,
    };
  }

  function canvasCallFingerprint() {
    return {
      fillRect: fillRect.mock.calls.length,
      beginPath: beginPath.mock.calls.length,
      moveTo: moveTo.mock.calls.length,
      lineTo: lineTo.mock.calls.length,
      arc: arc.mock.calls.length,
      fill: fill.mock.calls.length,
      stroke: stroke.mock.calls.length,
      fillText: fillText.mock.calls.map(([text]) => String(text)),
    };
  }

  beforeEach(() => {
    localStorage.clear();
    fillText.mockReset();
    arc.mockReset();
    stroke.mockReset();
    moveTo.mockReset();
    lineTo.mockReset();
    fill.mockReset();
    fillRect.mockReset();
    beginPath.mockReset();
    setTransform.mockReset();
    (drawRoutePreviewWeatherCells as jest.Mock).mockClear();
    (isPointerInsideWeatherCellCircle as jest.Mock).mockImplementation(
      jest.requireActual<
        typeof import("@/utility/flightPlanSetup/weatherCellPlacement")
      >("@/utility/flightPlanSetup/weatherCellPlacement")
        .isPointerInsideWeatherCellCircle
    );
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(mockCanvasContext() as unknown as RenderingContext);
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
    expect(drawnTexts()).toEqual(["RJTT", "KOITO", "RJAA", "Now"]);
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
      error: false,
      lines: [{ key: "fps.chart.noNearbyFix", vars: { km: 150 } }],
    });
  });

  it("keeps canvas draw calls identical when weather cells are absent", () => {
    const { unmount } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
      />
    );
    const withoutWeather = canvasCallFingerprint();
    expect(drawRoutePreviewWeatherCells).toHaveBeenCalledWith(
      expect.anything(),
      undefined,
      expect.anything(),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      null
    );
    unmount();

    fillText.mockReset();
    arc.mockReset();
    stroke.mockReset();
    moveTo.mockReset();
    lineTo.mockReset();
    fill.mockReset();
    fillRect.mockReset();
    beginPath.mockReset();
    (drawRoutePreviewWeatherCells as jest.Mock).mockClear();

    renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={[]}
      />
    );
    expect(canvasCallFingerprint()).toEqual(withoutWeather);
    expect(drawRoutePreviewWeatherCells).toHaveBeenCalledWith(
      expect.anything(),
      [],
      expect.anything(),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      null
    );
  });

  it("draws weather cells before the route stroke and aircraft marker", () => {
    renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={weatherCells}
      />
    );
    expect(drawRoutePreviewWeatherCells).toHaveBeenCalledWith(
      expect.anything(),
      weatherCells,
      expect.anything(),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      null
    );
    const weatherOrder = (drawRoutePreviewWeatherCells as jest.Mock).mock
      .invocationCallOrder[0];
    const firstRouteMoveOrder = moveTo.mock.invocationCallOrder[0];
    const firstFixArcOrder = arc.mock.invocationCallOrder[0];
    expect(weatherOrder).toBeDefined();
    expect(firstRouteMoveOrder).toBeDefined();
    expect(firstFixArcOrder).toBeDefined();
    expect(weatherOrder!).toBeLessThan(firstRouteMoveOrder!);
    expect(weatherOrder!).toBeLessThan(firstFixArcOrder!);
  });

  it("still picks a route fix when the click is inside a weather cell", () => {
    const onPickRoute = jest.fn();
    const { container } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={[
          {
            latitude: 35.5,
            longitude: 139.7,
            radiusNm: 40,
            intensity: "HEAVY",
          },
        ]}
        onPickRoute={onPickRoute}
      />
    );
    const canvas = container.querySelector("canvas");
    if (!canvas) throw new Error("expected a canvas");
    jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 640,
      bottom: 480,
      width: 640,
      height: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const bounds = computeBounds([
      { latitude: 35.5, longitude: 139.7 },
      { latitude: 35.6, longitude: 140.0 },
      { latitude: 35.7, longitude: 140.3 },
      { latitude: 35.5, longitude: 139.7 },
    ]);
    const rjtt = toCanvas(35.5, 139.7, bounds.center, bounds.range, 640, 480);
    fireEvent.click(canvas, { clientX: rjtt.x, clientY: rjtt.y });
    expect(onPickRoute).toHaveBeenCalledWith({
      kind: "append",
      fixName: "RJTT",
    });
  });

  function fireCanvasPointer(
    canvas: HTMLCanvasElement,
    type: "pointerdown" | "pointermove" | "pointerup",
    init: {
      clientX: number;
      clientY: number;
      button?: number;
      buttons?: number;
    }
  ) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: init.button ?? 0,
      buttons: init.buttons ?? 0,
      clientX: init.clientX,
      clientY: init.clientY,
    });
    Object.defineProperty(event, "pointerId", { value: 1 });
    fireEvent(canvas, event);
  }

  function mockCanvasRect(canvas: HTMLCanvasElement) {
    jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 640,
      bottom: 480,
      width: 640,
      height: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
  }

  it("places the selected weather cell on click and shows the hint", () => {
    const onWeatherCellPlace = jest.fn();
    const onPickRoute = jest.fn();
    const { container } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={weatherCells}
        selectedWeatherCellIndex={0}
        onPickRoute={onPickRoute}
        onWeatherCellPlace={onWeatherCellPlace}
      />
    );
    expect(screen.getByTestId("fps-weather-place-hint")).toHaveTextContent(
      /CELL 1/
    );
    expect(drawRoutePreviewWeatherCells).toHaveBeenCalledWith(
      expect.anything(),
      weatherCells,
      expect.anything(),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      0
    );
    const canvas = container.querySelector("canvas");
    if (!canvas) throw new Error("expected a canvas");
    mockCanvasRect(canvas);
    fireEvent.click(canvas, { clientX: 320, clientY: 240 });
    expect(onWeatherCellPlace).toHaveBeenCalledTimes(1);
    expect(onWeatherCellPlace).toHaveBeenCalledWith(0, 35.6, 140);
    expect(onPickRoute).not.toHaveBeenCalled();
  });

  it("drags the selected weather cell and commits once on pointer up", () => {
    const onWeatherCellPlace = jest.fn();
    const onPickRoute = jest.fn();
    (isPointerInsideWeatherCellCircle as jest.Mock).mockReturnValue(true);
    const { container } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={[
          {
            latitude: 35.5,
            longitude: 139.7,
            radiusNm: 40,
            intensity: "HEAVY",
          },
        ]}
        selectedWeatherCellIndex={0}
        onPickRoute={onPickRoute}
        onWeatherCellPlace={onWeatherCellPlace}
        onInitialPositionGeoChange={jest.fn()}
      />
    );
    const canvas = container.querySelector("canvas");
    if (!canvas) throw new Error("expected a canvas");
    mockCanvasRect(canvas);
    fireCanvasPointer(canvas, "pointerdown", {
      button: 0,
      buttons: 1,
      clientX: 100,
      clientY: 100,
    });
    expect(isPointerInsideWeatherCellCircle).toHaveBeenCalled();
    fireCanvasPointer(canvas, "pointermove", {
      buttons: 1,
      clientX: 140,
      clientY: 120,
    });
    expect(onWeatherCellPlace).not.toHaveBeenCalled();
    fireCanvasPointer(canvas, "pointerup", {
      button: 0,
      clientX: 140,
      clientY: 120,
    });
    expect(onWeatherCellPlace).toHaveBeenCalledTimes(1);
    expect(onWeatherCellPlace).toHaveBeenCalledWith(0, 35.7704, 139.7633);
    fireEvent.click(canvas, {
      clientX: 140,
      clientY: 120,
    });
    expect(onWeatherCellPlace).toHaveBeenCalledTimes(1);
    expect(onPickRoute).not.toHaveBeenCalled();
  });

  it("suppresses initial-position drag while a weather cell is selected", () => {
    const onInitialPositionGeoChange = jest.fn();
    const onWeatherCellPlace = jest.fn();
    const { container } = renderWithLocale(
      <RoutePreviewMap
        selectedAircraft={aircraft}
        waypoints={[]}
        radioNavAids={[]}
        airportPositions={airportPositions}
        weatherCells={weatherCells}
        selectedWeatherCellIndex={0}
        onWeatherCellPlace={onWeatherCellPlace}
        onInitialPositionGeoChange={onInitialPositionGeoChange}
      />
    );
    const canvas = container.querySelector("canvas");
    if (!canvas) throw new Error("expected a canvas");
    mockCanvasRect(canvas);
    const bounds = computeBounds([
      { latitude: 35.5, longitude: 139.7 },
      { latitude: 35.6, longitude: 140.0 },
      { latitude: 35.7, longitude: 140.3 },
      { latitude: 35.5, longitude: 139.7 },
    ]);
    const now = toCanvas(35.5, 139.7, bounds.center, bounds.range, 640, 480);
    fireEvent.pointerDown(canvas, {
      button: 0,
      clientX: now.x,
      clientY: now.y,
      pointerId: 1,
    });
    fireEvent.pointerMove(canvas, {
      clientX: now.x + 30,
      clientY: now.y + 10,
      pointerId: 1,
    });
    fireEvent.pointerUp(canvas, {
      clientX: now.x + 30,
      clientY: now.y + 10,
      pointerId: 1,
    });
    expect(onInitialPositionGeoChange).not.toHaveBeenCalled();
  });
});
