import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import WeatherCellsPanel from "./weatherCellsPanel";
import * as weatherApi from "@/utility/api/weather";
import { MAX_WEATHER_CELLS } from "@/utility/weather/weatherCellDraft";

jest.mock("@/utility/api/weather", () => {
  const actual = jest.requireActual<typeof weatherApi>("@/utility/api/weather");
  return {
    ...actual,
    fetchWeather: jest.fn(),
    updateWeather: jest.fn(),
  };
});

const fetchWeather = weatherApi.fetchWeather as jest.Mock;
const updateWeather = weatherApi.updateWeather as jest.Mock;

const emptyWeather = {
  cellCount: 0,
  cells: [],
};

const oneCell = {
  latitude: 35.55,
  longitude: 139.78,
  radiusNm: 10,
  intensity: "MODERATE" as const,
  baseAltitudeFt: null,
  topAltitudeFt: null,
};

const oneCellWeather = {
  cellCount: 1,
  cells: [oneCell],
};

describe("WeatherCellsPanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    fetchWeather.mockReset();
    updateWeather.mockReset();
    fetchWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  function mountPanel() {
    view = render(<WeatherCellsPanel />);
    return view;
  }

  it("loads active cells on mount", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    expect(await screen.findByTestId("weather-cells-list")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
    expect(screen.getByText("WEATHER CELLS (1)")).toBeTruthy();
    expect(fetchWeather).toHaveBeenCalled();
  });

  it("adds a cell after successful updateWeather", async () => {
    updateWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.change(screen.getByTestId("weather-cells-latitude-input"), {
      target: { value: "35.55" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-longitude-input"), {
      target: { value: "139.78" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-radius-input"), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-intensity-select"), {
      target: { value: "MODERATE" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-base-altitude-input"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-top-altitude-input"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledTimes(1);
    });
    expect(updateWeather).toHaveBeenCalledWith([
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    ]);
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 MODERATE 35.5500, 139.7800 · 10 NM");
  });

  it("ignores aborted updateWeather results without changing the list", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("blocks submission on invalid draft without calling updateWeather", async () => {
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.change(screen.getByTestId("weather-cells-latitude-input"), {
      target: { value: "999" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    expect(
      await screen.findByTestId("weather-cells-draft-error")
    ).toHaveTextContent("Latitude must be a number from -90 to 90");
    expect(screen.getByTestId("weather-cells-draft-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(updateWeather).not.toHaveBeenCalled();
  });

  it("removes a cell and updates from the server response", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([]);
    });
    expect(await screen.findByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("clears all cells", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([]);
    });
    expect(await screen.findByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("keeps the displayed list on API error", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    expect(
      await screen.findByTestId("weather-cells-action-error")
    ).toHaveTextContent("weather.cells must contain at most 20 elements");
    expect(screen.getByTestId("weather-cells-action-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("disables ADD CELL and shows a cap notice at 20 cells", async () => {
    const cells = Array.from({ length: MAX_WEATHER_CELLS }, (_, index) => ({
      latitude: 35 + index * 0.01,
      longitude: 139.78,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    }));
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: MAX_WEATHER_CELLS, cells },
    });
    mountPanel();
    expect(
      await screen.findByTestId("weather-cells-cap-notice")
    ).toHaveTextContent(`Maximum ${MAX_WEATHER_CELLS} weather cells`);
    expect(screen.getByTestId("weather-cells-add-button")).toBeDisabled();
    expect(
      screen.getByText(`WEATHER CELLS (${MAX_WEATHER_CELLS})`)
    ).toBeTruthy();
  });

  it("disables CLEAR ALL when there are zero cells", async () => {
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    expect(screen.getByTestId("weather-cells-clear-all-button")).toBeDisabled();
  });

  it("refreshes active cells from fetchWeather", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather });
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 MODERATE 35.5500, 139.7800 · 10 NM");
  });

  it("shows load errors with role alert", async () => {
    fetchWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "HTTP 500",
    });
    mountPanel();
    expect(
      await screen.findByTestId("weather-cells-load-error")
    ).toHaveTextContent("HTTP 500");
    expect(screen.getByTestId("weather-cells-load-error")).toHaveAttribute(
      "role",
      "alert"
    );
  });

  it("disables REMOVE while a REFRESH is pending so a stale read cannot restore removed cells", async () => {
    let resolveRefresh: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 2,
          cells: [
            oneCell,
            {
              latitude: 35.6,
              longitude: 139.8,
              radiusNm: 8,
              intensity: "HEAVY",
              baseAltitudeFt: null,
              topAltitudeFt: null,
            },
          ],
        },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          })
      );
    mountPanel();
    await screen.findByTestId("weather-cells-row-1");
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    expect(screen.getByTestId("weather-cells-remove-button-0")).toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    expect(updateWeather).not.toHaveBeenCalled();
    resolveRefresh?.({
      ok: true,
      data: {
        cellCount: 2,
        cells: [
          oneCell,
          {
            latitude: 35.6,
            longitude: 139.8,
            radiusNm: 8,
            intensity: "HEAVY",
            baseAltitudeFt: null,
            topAltitudeFt: null,
          },
        ],
      },
    });
    expect(
      await screen.findByTestId("weather-cells-row-label-1")
    ).toHaveTextContent("#2 HEAVY 35.6000, 139.8000 · 8 NM");
  });

  it("disables ADD CELL while the mount load is pending", async () => {
    let resolveMount: ((value: unknown) => void) | undefined;
    fetchWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMount = resolve;
        })
    );
    mountPanel();
    expect(screen.getByTestId("weather-cells-add-button")).toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    expect(updateWeather).not.toHaveBeenCalled();
    resolveMount?.({ ok: true, data: emptyWeather });
    expect(await screen.findByTestId("weather-cells-empty")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-add-button")).not.toBeDisabled();
  });

  it("sends exactly one PUT when ADD CELL is clicked twice synchronously", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    const addButton = screen.getByTestId("weather-cells-add-button");
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    expect(updateWeather).toHaveBeenCalledTimes(1);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 MODERATE 35.5500, 139.7800 · 10 NM");
  });

  it("removes the selected cell from a multi-cell list", async () => {
    const secondCell = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [oneCell, secondCell] },
    });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [secondCell] },
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-1");
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([
        {
          latitude: 35.6,
          longitude: 139.8,
          radiusNm: 8,
          intensity: "HEAVY",
          baseAltitudeFt: null,
          topAltitudeFt: null,
        },
      ]);
    });
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 HEAVY 35.6000, 139.8000 · 8 NM");
    expect(screen.queryByTestId("weather-cells-row-1")).toBeNull();
  });

  it("puts edited non-default values for every add-cell field", async () => {
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 1,
        cells: [
          {
            latitude: 34.1,
            longitude: 138.2,
            radiusNm: 12.5,
            intensity: "HEAVY",
            baseAltitudeFt: 1000,
            topAltitudeFt: 8000,
          },
        ],
      },
    });
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.change(screen.getByTestId("weather-cells-latitude-input"), {
      target: { value: "34.1" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-longitude-input"), {
      target: { value: "138.2" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-radius-input"), {
      target: { value: "12.5" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-intensity-select"), {
      target: { value: "HEAVY" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-base-altitude-input"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-top-altitude-input"), {
      target: { value: "8000" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([
        {
          latitude: 34.1,
          longitude: 138.2,
          radiusNm: 12.5,
          intensity: "HEAVY",
          baseAltitudeFt: 1000,
          topAltitudeFt: 8000,
        },
      ]);
    });
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 HEAVY 34.1000, 138.2000 · 12.5 NM · 1000–8000 ft");
  });

  it("shows an English rejection when the API returns Japanese text", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "入力データの検証に失敗しました",
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    expect(
      await screen.findByTestId("weather-cells-action-error")
    ).toHaveTextContent("Weather update rejected (HTTP 400)");
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("uses text decimal drift inputs and omits blank drift from ADD", async () => {
    updateWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    const speedInput = screen.getByTestId("weather-cells-drift-speed-input");
    const headingInput = screen.getByTestId(
      "weather-cells-drift-heading-input"
    );
    expect(speedInput).toHaveAttribute("type", "text");
    expect(speedInput).toHaveAttribute("inputMode", "decimal");
    expect(headingInput).toHaveAttribute("type", "text");
    expect(headingInput).toHaveAttribute("inputMode", "decimal");
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([
        {
          latitude: 35.55,
          longitude: 139.78,
          radiusNm: 10,
          intensity: "MODERATE",
        },
      ]);
    });
  });

  it("adds a drifting cell and shows drift on the list row", async () => {
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 1,
        cells: [
          {
            latitude: 35.55,
            longitude: 139.78,
            radiusNm: 10,
            intensity: "MODERATE",
            baseAltitudeFt: null,
            topAltitudeFt: null,
            driftSpeedKt: 25,
            driftHeadingDeg: 90,
          },
        ],
      },
    });
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.change(screen.getByTestId("weather-cells-drift-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-drift-heading-input"), {
      target: { value: "090" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([
        {
          latitude: 35.55,
          longitude: 139.78,
          radiusNm: 10,
          intensity: "MODERATE",
          driftSpeedKt: 25,
          driftHeadingDeg: 90,
        },
      ]);
    });
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM · drift 25 kt / 090"
    );
  });

  it("preserves existing drift fields when REMOVE resends remaining cells", async () => {
    const drifting = {
      latitude: 35.55,
      longitude: 139.78,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
      driftSpeedKt: 25,
      driftHeadingDeg: 90,
    };
    const stationary = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
      driftSpeedKt: null,
      driftHeadingDeg: null,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [drifting, stationary] },
    });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [drifting] },
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-1");
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-1"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([drifting]);
    });
  });

  it("preserves existing drift fields when ADD appends a new cell", async () => {
    const drifting = {
      latitude: 35.55,
      longitude: 139.78,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
      driftSpeedKt: 25,
      driftHeadingDeg: 90,
    };
    const added = {
      latitude: 34.1,
      longitude: 138.2,
      radiusNm: 12.5,
      intensity: "HEAVY" as const,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [drifting] },
    });
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 2,
        cells: [
          drifting,
          {
            ...added,
            baseAltitudeFt: null,
            topAltitudeFt: null,
            driftSpeedKt: null,
            driftHeadingDeg: null,
          },
        ],
      },
    });
    mountPanel();
    await screen.findByTestId("weather-cells-row-0");
    fireEvent.change(screen.getByTestId("weather-cells-latitude-input"), {
      target: { value: "34.1" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-longitude-input"), {
      target: { value: "138.2" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-radius-input"), {
      target: { value: "12.5" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-intensity-select"), {
      target: { value: "HEAVY" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await waitFor(() => {
      expect(updateWeather).toHaveBeenCalledWith([drifting, added]);
    });
  });

  it("wraps the panel header so CLEAR ALL stays inside the panel", async () => {
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    expect(screen.getByTestId("weather-cells-panel-header").className).toBe(
      "flex flex-wrap items-center justify-between gap-1.5 mb-2"
    );
  });

  it("shows Failed to load weather cells instead of an HTTP 0 fallback", async () => {
    fetchWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "気象の読込に失敗しました",
    });
    mountPanel();
    expect(
      await screen.findByTestId("weather-cells-load-error")
    ).toHaveTextContent("Failed to load weather cells");
    expect(
      screen.getByTestId("weather-cells-load-error")
    ).not.toHaveTextContent("HTTP 0");
  });

  it("serializes requests with requestLockRef without a mutation epoch", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await screen.findByTestId("weather-cells-empty");
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(fetchWeather).toHaveBeenCalledTimes(1);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    expect(
      await screen.findByTestId("weather-cells-row-label-0")
    ).toHaveTextContent("#1 MODERATE 35.5500, 139.7800 · 10 NM");
  });
});
