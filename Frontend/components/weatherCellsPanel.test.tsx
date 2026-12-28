import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import WeatherCellsPanel from "./weatherCellsPanel";
import * as weatherApi from "@/utility/api/weather";
import { downloadBlob } from "@/utility/browser/downloadBlob";
import { MAX_WEATHER_CELLS } from "@/utility/weather/weatherCellDraft";
import * as weatherDownload from "@/utility/weather/weatherDownload";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

jest.mock("@/utility/api/weather", () => {
  const actual = jest.requireActual<typeof weatherApi>("@/utility/api/weather");
  return {
    ...actual,
    fetchWeather: jest.fn(),
    updateWeather: jest.fn(),
  };
});

jest.mock("@/utility/browser/downloadBlob", () => ({
  downloadBlob: jest.fn(),
}));

jest.mock("@/utility/weather/weatherDownload", () => {
  const actual = jest.requireActual<typeof weatherDownload>(
    "@/utility/weather/weatherDownload"
  );
  return {
    ...actual,
    weatherDownloadFilename: jest.fn(
      () => "horus-weather-20261228T123456Z.json"
    ),
  };
});

const fetchWeather = weatherApi.fetchWeather as jest.Mock;
const updateWeather = weatherApi.updateWeather as jest.Mock;
const downloadBlobMock = downloadBlob as jest.MockedFunction<
  typeof downloadBlob
>;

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

const driftedCell = {
  latitude: 35.6501,
  longitude: 139.8902,
  radiusNm: 10,
  intensity: "MODERATE" as const,
  baseAltitudeFt: null,
  topAltitudeFt: null,
  driftSpeedKt: 40,
  driftHeadingDeg: 90,
};

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function readBlobText(blob: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(String(reader.result ?? ""));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("FileReader failed"));
    };
    reader.readAsText(blob);
  });
}

describe("WeatherCellsPanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchWeather.mockReset();
    updateWeather.mockReset();
    downloadBlobMock.mockReset();
    fetchWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
  });

  function mountPanel() {
    view = render(<WeatherCellsPanel />);
    return view;
  }

  it("loads active cells on mount", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-list")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
    expect(screen.getByText("WEATHER CELLS (1)")).toBeTruthy();
    expect(fetchWeather).toHaveBeenCalled();
  });

  it("updates list coordinates from the live poll after one interval", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM · drift 40 kt / 090"
    );
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
  });

  it("keeps the REMOVE button DOM node and focus across a poll tick with drifted coordinates", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    mountPanel();
    await settle();
    const removeBefore = screen.getByTestId("weather-cells-remove-button-0");
    removeBefore.focus();
    expect(document.activeElement).toBe(removeBefore);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    const removeAfter = screen.getByTestId("weather-cells-remove-button-0");
    expect(removeAfter).toBe(removeBefore);
    expect(removeAfter.isConnected).toBe(true);
    expect(document.activeElement).toBe(removeAfter);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
  });

  it("keeps each REMOVE button identity across a poll when two cells drift", async () => {
    const second = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const driftedSecond = {
      ...second,
      latitude: 35.61,
      longitude: 139.81,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 2, cells: [oneCell, second] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 2,
          cells: [{ ...oneCell, latitude: 35.56 }, driftedSecond],
        },
      });
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mountPanel();
    await settle();
    const remove0Before = screen.getByTestId("weather-cells-remove-button-0");
    const remove1Before = screen.getByTestId("weather-cells-remove-button-1");
    remove1Before.focus();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    const remove0After = screen.getByTestId("weather-cells-remove-button-0");
    const remove1After = screen.getByTestId("weather-cells-remove-button-1");
    expect(remove0After).toBe(remove0Before);
    expect(remove1After).toBe(remove1Before);
    expect(document.activeElement).toBe(remove1After);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5600, 139.7800 · 10 NM"
    );
    expect(screen.getByTestId("weather-cells-row-label-1")).toHaveTextContent(
      "#2 HEAVY 35.6100, 139.8100 · 8 NM"
    );
    expect(
      consoleError.mock.calls.some((call) =>
        String(call[0]).includes("same key")
      )
    ).toBe(false);
    consoleError.mockRestore();
  });

  it("completes REMOVE when mouseDown precedes a poll tick and click follows it", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    const removeButton = screen.getByTestId("weather-cells-remove-button-0");
    fireEvent.mouseDown(removeButton);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("weather-cells-remove-button-0")).toBe(
      removeButton
    );
    fireEvent.mouseUp(removeButton);
    fireEvent.click(removeButton);
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([]);
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("opens EDIT with full-precision prefilled fields and keeps typed values across a poll tick", async () => {
    const preciseLatitude = 35.54999812768139;
    const preciseLongitude = 139.88130829413612;
    const precise = {
      ...driftedCell,
      latitude: preciseLatitude,
      longitude: preciseLongitude,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [precise] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...precise,
              latitude: 35.56,
              longitude: 139.9,
            },
          ],
        },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-edit-latitude-input")).toHaveValue(
      String(preciseLatitude)
    );
    expect(
      screen.getByTestId("weather-cells-edit-longitude-input")
    ).toHaveValue(String(preciseLongitude));
    expect(screen.getByTestId("weather-cells-edit-radius-input")).toHaveValue(
      "10"
    );
    expect(
      screen.getByTestId("weather-cells-edit-intensity-select")
    ).toHaveValue("MODERATE");
    expect(
      screen.getByTestId("weather-cells-edit-drift-speed-input")
    ).toHaveValue("40");
    expect(
      screen.getByTestId("weather-cells-edit-drift-heading-input")
    ).toHaveValue("90");
    expect(screen.getByTestId("weather-cells-latitude-input")).toHaveValue(
      "35.55"
    );
    fireEvent.change(
      screen.getByTestId("weather-cells-edit-intensity-select"),
      {
        target: { value: "HEAVY" },
      }
    );
    fireEvent.change(screen.getByTestId("weather-cells-edit-radius-input"), {
      target: { value: "15" },
    });
    expect(
      screen.getByTestId("weather-cells-edit-button-0")
    ).not.toBeDisabled();
    expect(screen.getByTestId("weather-cells-edit-button-0")).toBeEnabled();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    expect(
      screen.getByTestId("weather-cells-edit-intensity-select")
    ).toHaveValue("HEAVY");
    expect(screen.getByTestId("weather-cells-edit-radius-input")).toHaveValue(
      "15"
    );
    expect(screen.getByTestId("weather-cells-edit-latitude-input")).toHaveValue(
      String(preciseLatitude)
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5600, 139.9000 · 10 NM · drift 40 kt / 090"
    );
  });

  it("disables EDIT on other rows while one editor is open", async () => {
    const second = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [oneCell, second] },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-button-1")).toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-1"));
    expect(screen.queryByTestId("weather-cells-edit-form-1")).toBeNull();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("SAVE with only intensity changed puts fresh drifted coordinates at the same index", async () => {
    const otherDrifted = {
      latitude: 35.7,
      longitude: 140.0,
      radiusNm: 8,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
      driftSpeedKt: 20,
      driftHeadingDeg: 180,
    };
    const mountCells = {
      cellCount: 2,
      cells: [
        {
          ...driftedCell,
          latitude: 35.55,
          longitude: 139.78,
        },
        {
          ...otherDrifted,
          latitude: 35.65,
          longitude: 139.95,
        },
      ],
    };
    const freshCells = {
      cellCount: 2,
      cells: [driftedCell, otherDrifted],
    };
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: mountCells })
      .mockResolvedValueOnce({ ok: true, data: freshCells });
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 2,
        cells: [{ ...driftedCell, intensity: "HEAVY" }, otherDrifted],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.change(
      screen.getByTestId("weather-cells-edit-intensity-select"),
      {
        target: { value: "HEAVY" },
      }
    );
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([
      {
        latitude: 35.6501,
        longitude: 139.8902,
        radiusNm: 10,
        intensity: "HEAVY",
        driftSpeedKt: 40,
        driftHeadingDeg: 90,
      },
      otherDrifted,
    ]);
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
  });

  it("SAVE with changed latitude keeps the fresh longitude when longitude text is unchanged", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 1,
        cells: [{ ...driftedCell, latitude: 34.1 }],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.change(screen.getByTestId("weather-cells-edit-latitude-input"), {
      target: { value: "34.1" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([
      {
        latitude: 34.1,
        longitude: 139.8902,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: 40,
        driftHeadingDeg: 90,
      },
    ]);
  });

  it("blocks SAVE on invalid editor without GET or PUT", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.change(screen.getByTestId("weather-cells-edit-latitude-input"), {
      target: { value: "999" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-edit-error")).toHaveTextContent(
      "Latitude must be a number from -90 to 90"
    );
    expect(screen.getByTestId("weather-cells-edit-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount);
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("keeps the editor open with an English error when pre-SAVE GET fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "HTTP 500"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("closes the editor and replaces the list when SAVE finds the index gone", async () => {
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
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [oneCell] },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-1"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.queryByTestId("weather-cells-edit-form-1")).toBeNull();
    expect(screen.queryByTestId("weather-cells-row-1")).toBeNull();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "Cell no longer exists"
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("CANCEL closes the editor without sending requests", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-edit-cancel-button"));
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount);
  });

  it("keeps the list and shows an English error when REMOVE PUT fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("REMOVE of the edited row closes the editor", async () => {
    const second = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [oneCell, second] },
    });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [second] },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
    expect(updateWeather).toHaveBeenCalledWith([second]);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 HEAVY 35.6000, 139.8000 · 8 NM"
    );
  });

  it("keeps the editor open when REMOVE targets a higher-index row", async () => {
    const second = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 8,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [oneCell, second] },
    });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [oneCell] },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-1"));
    await settle();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-edit-latitude-input")).toHaveValue(
      "35.55"
    );
  });

  it("decrements the editor index after REMOVE of a lower index and SAVE targets the intended cell", async () => {
    const cellA = {
      latitude: 35.5,
      longitude: 139.7,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellB = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellC = {
      latitude: 35.7,
      longitude: 139.9,
      radiusNm: 10,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 2, cells: [cellB, cellC] },
      });
    updateWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 2, cells: [cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 2,
          cells: [{ ...cellB, radiusNm: 12 }, cellC],
        },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-1"));
    fireEvent.change(screen.getByTestId("weather-cells-edit-radius-input"), {
      target: { value: "12" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-edit-latitude-input")).toHaveValue(
      "35.6"
    );
    expect(screen.getByTestId("weather-cells-edit-radius-input")).toHaveValue(
      "12"
    );
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(updateWeather).toHaveBeenLastCalledWith([
      {
        latitude: 35.6,
        longitude: 139.8,
        radiusNm: 12,
        intensity: "MODERATE",
      },
      cellC,
    ]);
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
  });

  it("moves the editor with the cell when REMOVE shifts a higher editing index down", async () => {
    const cellA = {
      latitude: 35.5,
      longitude: 139.7,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellB = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellC = {
      latitude: 35.7,
      longitude: 139.9,
      radiusNm: 10,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 2, cells: [cellB, cellC] },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-2"));
    fireEvent.change(screen.getByTestId("weather-cells-edit-radius-input"), {
      target: { value: "18" },
    });
    expect(screen.getByTestId("weather-cells-edit-form-2")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-2")).toBeNull();
    expect(screen.getByTestId("weather-cells-edit-form-1")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-edit-latitude-input")).toHaveValue(
      "35.7"
    );
    expect(screen.getByTestId("weather-cells-edit-radius-input")).toHaveValue(
      "18"
    );
    expect(
      screen.getByTestId("weather-cells-edit-button-1")
    ).not.toBeDisabled();
  });

  it("re-enables EDIT after REFRESH shrinks the list below the editing index", async () => {
    const cellA = {
      latitude: 35.5,
      longitude: 139.7,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellB = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellC = {
      latitude: 35.7,
      longitude: 139.9,
      radiusNm: 10,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [cellA] },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-2"));
    expect(screen.getByTestId("weather-cells-edit-form-2")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-2")).toBeNull();
    expect(
      screen.getByTestId("weather-cells-edit-button-0")
    ).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("closes the editor when a poll shrinks the list below the editing index", async () => {
    const cellA = {
      latitude: 35.5,
      longitude: 139.7,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellB = {
      latitude: 35.6,
      longitude: 139.8,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    const cellC = {
      latitude: 35.7,
      longitude: 139.9,
      radiusNm: 10,
      intensity: "HEAVY" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 3, cells: [cellA, cellB, cellC] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [cellA] },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-2"));
    expect(screen.getByTestId("weather-cells-edit-form-2")).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-2")).toBeNull();
    expect(
      screen.getByTestId("weather-cells-edit-button-0")
    ).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("styles draft field labels and inputs for operator readability", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    const latitudeInput = screen.getByTestId("weather-cells-latitude-input");
    expect(latitudeInput.className).toContain("font-mono");
    expect(latitudeInput.className).toContain("text-center");
    expect(latitudeInput.className).toContain("bg-atc-surface-elevated");
    expect(latitudeInput.parentElement?.className).toContain("tracking-wider");
    expect(latitudeInput.parentElement?.className).toContain(
      "text-atc-text-muted"
    );
  });

  it("clears a SAVE action error when REFRESH replaces the list", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
  });

  it("does not reset typed edit fields when EDIT is clicked again on the open row", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.change(screen.getByTestId("weather-cells-edit-radius-input"), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-radius-input")).toHaveValue(
      "15"
    );
  });

  it("sends exactly one SAVE pre-mutation GET when SAVE is clicked twice synchronously", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    const saveButton = screen.getByTestId("weather-cells-edit-save-button");
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    expect(updateWeather).toHaveBeenCalledTimes(1);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
  });

  it("does not show an edit error alert before SAVE validation fails", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.queryByTestId("weather-cells-edit-error")).toBeNull();
  });

  it("does not start EDIT while a request holds the lock", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-edit-button-0")).toBeDisabled();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
    resolveUpdate?.({ ok: true, data: emptyWeather });
    await settle();
  });

  it("keeps the editor open when SAVE pre-mutation GET is aborted", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "aborted",
        message: "Request aborted",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
  });

  it("does not finish SAVE after unmount during the pre-mutation GET", async () => {
    let resolveFresh: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFresh = resolve;
          })
      );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    view?.unmount();
    view = null;
    resolveFresh?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
  });

  it("CLEAR ALL closes the open editor", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(screen.queryByTestId("weather-cells-edit-form-0")).toBeNull();
    expect(updateWeather).toHaveBeenCalledWith([]);
  });

  it("keeps the editor open when SAVE PUT fails", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-edit-form-0")).toBeTruthy();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
  });

  it("keeps a SAVE action error across a successful poll tick", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-edit-button-0"));
    fireEvent.click(screen.getByTestId("weather-cells-edit-save-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
  });

  it("keeps EDIT and REMOVE focus across a poll tick", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    mountPanel();
    await settle();
    const editBefore = screen.getByTestId("weather-cells-edit-button-0");
    editBefore.focus();
    expect(document.activeElement).toBe(editBefore);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    const editAfter = screen.getByTestId("weather-cells-edit-button-0");
    expect(editAfter).toBe(editBefore);
    expect(document.activeElement).toBe(editAfter);
  });

  it("adds a cell after successful updateWeather", async () => {
    updateWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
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
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(updateWeather).toHaveBeenCalledWith([
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    ]);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("puts fresh drifted positions plus the new cell on ADD after drift", async () => {
    const mountCells = {
      cellCount: 1,
      cells: [
        {
          ...driftedCell,
          latitude: 35.55,
          longitude: 139.78,
        },
      ],
    };
    const freshCells = { cellCount: 1, cells: [driftedCell] };
    const added = {
      latitude: 34.1,
      longitude: 138.2,
      radiusNm: 12.5,
      intensity: "HEAVY" as const,
    };
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: mountCells })
      .mockResolvedValueOnce({ ok: true, data: freshCells });
    updateWeather.mockResolvedValue({
      ok: true,
      data: {
        cellCount: 2,
        cells: [
          driftedCell,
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
    await settle();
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
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([driftedCell, added]);
  });

  it("puts fresh drifted positions of remaining cells on REMOVE after drift", async () => {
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
    const mountCells = {
      cellCount: 2,
      cells: [
        {
          ...driftedCell,
          latitude: 35.55,
          longitude: 139.78,
        },
        stationary,
      ],
    };
    const freshCells = {
      cellCount: 2,
      cells: [driftedCell, stationary],
    };
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: mountCells })
      .mockResolvedValueOnce({ ok: true, data: freshCells });
    updateWeather.mockResolvedValue({
      ok: true,
      data: { cellCount: 1, cells: [driftedCell] },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-1"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([driftedCell]);
  });

  it("keeps the list and shows an English error when pre-mutation GET fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "HTTP 500"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("replaces the list from fresh cells when REMOVE index is out of range", async () => {
    const onlyFresh = {
      latitude: 35.7,
      longitude: 139.9,
      radiusNm: 5,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    };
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
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [onlyFresh] },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-1"));
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 LIGHT 35.7000, 139.9000 · 5 NM"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.queryByTestId("weather-cells-row-1")).toBeNull();
  });

  it("sends no PUT when ADD finds the fresh list already at the cell cap", async () => {
    const fullCells = Array.from({ length: MAX_WEATHER_CELLS }, (_, index) => ({
      latitude: 35 + index * 0.01,
      longitude: 139.78,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: null,
      topAltitudeFt: null,
    }));
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: MAX_WEATHER_CELLS, cells: fullCells },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(
      screen.getByText(`WEATHER CELLS (${MAX_WEATHER_CELLS})`)
    ).toBeTruthy();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.getByTestId("weather-cells-cap-notice")).toHaveTextContent(
      `Maximum ${MAX_WEATHER_CELLS} weather cells`
    );
  });

  it("skips the poll tick while a mutation holds the request lock", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    const callsDuringMutation = fetchWeather.mock.calls.length;
    expect(callsDuringMutation).toBeGreaterThan(callsAfterMount);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsDuringMutation);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("keeps the list when a live poll fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "network",
        message: "Request timed out or failed",
      });
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.queryByTestId("weather-cells-load-error")).toBeNull();
  });

  it("clears the poll interval on unmount", async () => {
    const clearIntervalSpy = jest.spyOn(global, "clearInterval");
    mountPanel();
    await settle();
    view?.unmount();
    view = null;
    expect(clearIntervalSpy).toHaveBeenCalled();
    clearIntervalSpy.mockRestore();
  });

  it("ignores aborted updateWeather results without changing the list", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("blocks submission on invalid draft without calling fetchWeather or updateWeather", async () => {
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.change(screen.getByTestId("weather-cells-latitude-input"), {
      target: { value: "999" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-draft-error")).toHaveTextContent(
      "Latitude must be a number from -90 to 90"
    );
    expect(screen.getByTestId("weather-cells-draft-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount);
  });

  it("removes a cell and updates from the server response", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([]);
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("clears all cells", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([]);
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("keeps the displayed list on API error", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "weather.cells must contain at most 20 elements"
    );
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
    await settle();
    expect(screen.getByTestId("weather-cells-cap-notice")).toHaveTextContent(
      `Maximum ${MAX_WEATHER_CELLS} weather cells`
    );
    expect(screen.getByTestId("weather-cells-add-button")).toBeDisabled();
    expect(
      screen.getByText(`WEATHER CELLS (${MAX_WEATHER_CELLS})`)
    ).toBeTruthy();
  });

  it("disables CLEAR ALL when there are zero cells", async () => {
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-clear-all-button")).toBeDisabled();
  });

  it("refreshes active cells from fetchWeather", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("shows a load error when REFRESH fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-load-error")).toHaveTextContent(
      "HTTP 500"
    );
    expect(screen.getByTestId("weather-cells-add-button")).not.toBeDisabled();
  });

  it("shows load errors with role alert", async () => {
    fetchWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "HTTP 500",
    });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-load-error")).toHaveTextContent(
      "HTTP 500"
    );
    expect(screen.getByTestId("weather-cells-load-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(screen.getByTestId("weather-cells-add-button")).not.toBeDisabled();
  });

  it("stays quiet when the mount load result is aborted", async () => {
    fetchWeather.mockResolvedValue({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
    mountPanel();
    await settle();
    expect(screen.queryByTestId("weather-cells-load-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-add-button")).not.toBeDisabled();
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
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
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
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-1")).toHaveTextContent(
      "#2 HEAVY 35.6000, 139.8000 · 8 NM"
    );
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
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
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
    await settle();
    const addButton = screen.getByTestId("weather-cells-add-button");
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("weather-cells-add-button")).toBeDisabled();
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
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
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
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
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 HEAVY 35.6000, 139.8000 · 8 NM"
    );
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
    await settle();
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
    await settle();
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
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 HEAVY 34.1000, 138.2000 · 12.5 NM · 1000–8000 ft"
    );
  });

  it("shows an English rejection when the API returns Japanese text", async () => {
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "入力データの検証に失敗しました",
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "Weather update rejected (HTTP 400)"
    );
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("uses text decimal drift inputs and omits blank drift from ADD", async () => {
    updateWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    const speedInput = screen.getByTestId("weather-cells-drift-speed-input");
    const headingInput = screen.getByTestId(
      "weather-cells-drift-heading-input"
    );
    expect(speedInput).toHaveAttribute("type", "text");
    expect(speedInput).toHaveAttribute("inputMode", "decimal");
    expect(headingInput).toHaveAttribute("type", "text");
    expect(headingInput).toHaveAttribute("inputMode", "decimal");
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    ]);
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
    await settle();
    fireEvent.change(screen.getByTestId("weather-cells-drift-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByTestId("weather-cells-drift-heading-input"), {
      target: { value: "090" },
    });
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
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
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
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
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-1"));
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([drifting]);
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
    await settle();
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
    await settle();
    expect(updateWeather).toHaveBeenCalledWith([drifting, added]);
  });

  it("wraps the panel header so CLEAR ALL stays inside the panel", async () => {
    mountPanel();
    await settle();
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
    await settle();
    expect(screen.getByTestId("weather-cells-load-error")).toHaveTextContent(
      "Failed to load weather cells"
    );
    expect(
      screen.getByTestId("weather-cells-load-error")
    ).not.toHaveTextContent("HTTP 0");
  });

  it("shows an English error when ADD pre-mutation GET fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 503",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "HTTP 503"
    );
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("keeps the list quiet when ADD pre-mutation GET is aborted", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "aborted",
        message: "Request aborted",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("keeps the list quiet when REMOVE pre-mutation GET is aborted", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "aborted",
        message: "Request aborted",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
    expect(screen.queryByTestId("weather-cells-action-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("does not apply a late poll result after unmount", async () => {
    let resolvePoll: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePoll = resolve;
          })
      );
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    view?.unmount();
    view = null;
    resolvePoll?.({
      ok: true,
      data: { cellCount: 1, cells: [driftedCell] },
    });
    await settle();
    expect(screen.queryByTestId("weather-cells-panel")).toBeNull();
  });

  it("does not apply a poll result that resolves while a mutation is locked", async () => {
    let resolvePoll: ((value: unknown) => void) | undefined;
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePoll = resolve;
          })
      )
      .mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-clear-all-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    resolvePoll?.({
      ok: true,
      data: { cellCount: 1, cells: [driftedCell] },
    });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
    resolveUpdate?.({ ok: true, data: emptyWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("keeps the post-REMOVE list when a stale poll started before REMOVE resolves afterward", async () => {
    let resolvePoll: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePoll = resolve;
          })
      )
      .mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockResolvedValue({ ok: true, data: emptyWeather });
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
    resolvePoll?.({
      ok: true,
      data: { cellCount: 1, cells: [driftedCell] },
    });
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
    expect(screen.queryByTestId("weather-cells-row-0")).toBeNull();
  });
  it("does not start another poll GET while the previous poll is still pending", async () => {
    let resolvePoll: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePoll = resolve;
          })
      );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL * 3);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    resolvePoll?.({ ok: true, data: oneCellWeather });
    await settle();
  });

  it("starts a later poll only after the previous poll finally clears in-flight", async () => {
    let resolveFirstPoll: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 1,
          cells: [
            {
              ...driftedCell,
              latitude: 35.55,
              longitude: 139.78,
            },
          ],
        },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstPoll = resolve;
          })
      )
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    resolveFirstPoll?.({
      ok: true,
      data: {
        cellCount: 1,
        cells: [
          {
            ...driftedCell,
            latitude: 35.6,
            longitude: 139.8,
          },
        ],
      },
    });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6000, 139.8000 · 10 NM · drift 40 kt / 090"
    );
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 2);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
  });

  it("does not let an older poll overwrite a newer list generation", async () => {
    let resolveStalePoll: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStalePoll = resolve;
          })
      )
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 1, cells: [driftedCell] },
      });
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
    resolveStalePoll?.({
      ok: true,
      data: {
        cellCount: 1,
        cells: [
          {
            ...oneCell,
            latitude: 35.0,
            longitude: 139.0,
          },
        ],
      },
    });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.6501, 139.8902 · 10 NM · drift 40 kt / 090"
    );
  });

  it("clears a mount loadError when a later poll succeeds", async () => {
    fetchWeather
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      })
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather });
    mountPanel();
    await settle();
    expect(screen.getByTestId("weather-cells-load-error")).toHaveTextContent(
      "HTTP 500"
    );
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.queryByTestId("weather-cells-load-error")).toBeNull();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("does not finish ADD after unmount during the pre-mutation GET", async () => {
    let resolveFresh: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFresh = resolve;
          })
      );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    await settle();
    view?.unmount();
    view = null;
    resolveFresh?.({ ok: true, data: emptyWeather });
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
  });

  it("does not finish REMOVE after unmount during the pre-mutation GET", async () => {
    let resolveFresh: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: oneCellWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFresh = resolve;
          })
      );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-remove-button-0"));
    await settle();
    view?.unmount();
    view = null;
    resolveFresh?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(updateWeather).not.toHaveBeenCalled();
  });

  it("sends exactly one pre-mutation GET when REMOVE is clicked twice synchronously", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    const removeButton = screen.getByTestId("weather-cells-remove-button-0");
    fireEvent.click(removeButton);
    fireEvent.click(removeButton);
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
    resolveUpdate?.({ ok: true, data: emptyWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
  });

  it("does not call beginRequest again when ADD is clicked under the lock after parse", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    const addButton = screen.getByTestId("weather-cells-add-button");
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    expect(updateWeather).toHaveBeenCalledTimes(1);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    await settle();
  });

  it("sends exactly one CLEAR ALL when clicked twice synchronously", async () => {
    let resolveUpdate: ((value: unknown) => void) | undefined;
    fetchWeather.mockResolvedValue({ ok: true, data: oneCellWeather });
    updateWeather.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    mountPanel();
    await settle();
    const clearButton = screen.getByTestId("weather-cells-clear-all-button");
    fireEvent.click(clearButton);
    fireEvent.click(clearButton);
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(updateWeather).toHaveBeenCalledWith([]);
    resolveUpdate?.({ ok: true, data: emptyWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-empty")).toBeTruthy();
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
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-add-button"));
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    expect(updateWeather).toHaveBeenCalledTimes(1);
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    resolveUpdate?.({ ok: true, data: oneCellWeather });
    await settle();
    expect(screen.getByTestId("weather-cells-row-label-0")).toHaveTextContent(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM"
    );
  });

  it("downloads live weather JSON via downloadBlob with the expected filename", async () => {
    const liveWeather = {
      cellCount: 1,
      cells: [driftedCell],
      windProfile: [
        { altitudeFt: 0, directionDeg: 270, speedKt: 10 },
        { altitudeFt: 10000, directionDeg: 250, speedKt: 30 },
      ],
    };
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: liveWeather })
      .mockResolvedValueOnce({ ok: true, data: liveWeather });
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-download-button"));
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const [blob, filename] = downloadBlobMock.mock.calls[0] ?? [];
    expect(filename).toBe("horus-weather-20261228T123456Z.json");
    expect(blob).toBeInstanceOf(Blob);
    expect((blob as Blob).type).toBe("application/json");
    const parsed = JSON.parse(await readBlobText(blob as Blob)) as {
      weather: {
        cells: unknown[];
        windProfile: unknown[];
      };
    };
    expect(parsed).toEqual({
      weather: {
        cells: [
          {
            latitude: 35.6501,
            longitude: 139.8902,
            radiusNm: 10,
            intensity: "MODERATE",
            driftSpeedKt: 40,
            driftHeadingDeg: 90,
          },
        ],
        windProfile: [
          { altitudeFt: 0, directionDeg: 270, speedKt: 10 },
          { altitudeFt: 10000, directionDeg: 250, speedKt: 30 },
        ],
      },
    });
  });

  it("disables DOWNLOAD WEATHER while the download request is in flight", async () => {
    let resolveDownload: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDownload = resolve;
          })
      );
    mountPanel();
    await settle();
    const downloadButton = screen.getByTestId("weather-cells-download-button");
    fireEvent.click(downloadButton);
    await settle();
    expect(downloadButton).toBeDisabled();
    expect(downloadBlobMock).not.toHaveBeenCalled();
    resolveDownload?.({
      ok: true,
      data: {
        cellCount: 1,
        cells: [driftedCell],
        windProfile: [{ altitudeFt: 3000, directionDeg: 180, speedKt: 20 }],
      },
    });
    await settle();
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    expect(downloadButton).not.toBeDisabled();
  });

  it("sends exactly one download GET when DOWNLOAD WEATHER is clicked twice synchronously", async () => {
    let resolveDownload: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDownload = resolve;
          })
      );
    mountPanel();
    await settle();
    const callsAfterMount = fetchWeather.mock.calls.length;
    const downloadButton = screen.getByTestId("weather-cells-download-button");
    fireEvent.click(downloadButton);
    fireEvent.click(downloadButton);
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterMount + 1);
    resolveDownload?.({ ok: true, data: emptyWeather });
    await settle();
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
  });

  it("skips download while a weather mutation request is in flight", async () => {
    let resolveRefresh: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          })
      );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-refresh-button"));
    await settle();
    const callsAfterRefresh = fetchWeather.mock.calls.length;
    fireEvent.click(screen.getByTestId("weather-cells-download-button"));
    await settle();
    expect(fetchWeather.mock.calls.length).toBe(callsAfterRefresh);
    expect(downloadBlobMock).not.toHaveBeenCalled();
    resolveRefresh?.({ ok: true, data: emptyWeather });
    await settle();
  });

  it("does not download after unmount during the fresh GET", async () => {
    let resolveDownload: ((value: unknown) => void) | undefined;
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDownload = resolve;
          })
      );
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-download-button"));
    await settle();
    view?.unmount();
    view = null;
    resolveDownload?.({ ok: true, data: emptyWeather });
    await settle();
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("shows an action error and skips download when fresh GET fails", async () => {
    fetchWeather
      .mockResolvedValueOnce({ ok: true, data: emptyWeather })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 503",
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("weather-cells-download-button"));
    await settle();
    expect(downloadBlobMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("weather-cells-action-error")).toHaveTextContent(
      "HTTP 503"
    );
    expect(
      screen.getByTestId("weather-cells-download-button")
    ).not.toBeDisabled();
  });
});
