import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { resetWeatherRowIdCounterForTests } from "@/utility/scenario/scenarioWeatherDraft";
import { WeatherEditor } from "./WeatherEditor";
import type { ScenarioWeatherBlock } from "@/utility/scenario/scenarioWeatherDraft";

function setField(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function fillValidCell(overrides?: {
  latitude?: string;
  longitude?: string;
  radiusNm?: string;
  intensity?: string;
  driftSpeedKt?: string;
  driftHeadingDeg?: string;
}) {
  setField("fps-weather-cell-latitude", overrides?.latitude ?? "35.55");
  setField("fps-weather-cell-longitude", overrides?.longitude ?? "139.78");
  setField("fps-weather-cell-radius", overrides?.radiusNm ?? "10");
  fireEvent.change(screen.getByTestId("fps-weather-cell-intensity"), {
    target: { value: overrides?.intensity ?? "HEAVY" },
  });
  if (overrides?.driftSpeedKt !== undefined) {
    setField("fps-weather-cell-drift-speed", overrides.driftSpeedKt);
  }
  if (overrides?.driftHeadingDeg !== undefined) {
    setField("fps-weather-cell-drift-heading", overrides.driftHeadingDeg);
  }
}

function fillValidWind(overrides?: {
  altitudeFt?: string;
  directionDeg?: string;
  speedKt?: string;
}) {
  setField("fps-weather-wind-altitude", overrides?.altitudeFt ?? "10000");
  setField("fps-weather-wind-direction", overrides?.directionDeg ?? "180");
  setField("fps-weather-wind-speed", overrides?.speedKt ?? "25");
}

describe("WeatherEditor", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
  });

  it("rejects an invalid latitude without committing", () => {
    let weather: ScenarioWeatherBlock | undefined;
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    expect(
      screen.getByText(translate("ja", "fps.weather.title"))
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("fps-weather-cell-add"));
    setField("fps-weather-cell-latitude", "91");
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));
    expect(
      screen.getByText(translate("ja", "fps.weather.error.latitude"))
    ).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("adds a weather cell with drift fields", () => {
    let weather: ScenarioWeatherBlock | undefined;
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-add"));
    fillValidCell({ driftSpeedKt: "20", driftHeadingDeg: "90" });
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));

    expect(onChange).toHaveBeenCalled();
    expect(weather?.cells).toHaveLength(1);
    expect(weather?.cells[0]?.intensity).toBe("HEAVY");
    expect(weather?.cells[0]?.driftSpeedKt).toBe(20);
  });

  it("adds a second cell, edits radius, and removes until cleared", () => {
    let weather: ScenarioWeatherBlock | undefined;
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-add"));
    fillValidCell({ driftSpeedKt: "20", driftHeadingDeg: "90" });
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));

    fireEvent.click(screen.getByTestId("fps-weather-cell-add"));
    fillValidCell({
      latitude: "35.6",
      longitude: "139.9",
      radiusNm: "8",
      intensity: "MODERATE",
    });
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));
    expect(weather?.cells).toHaveLength(2);

    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-0"));
    setField("fps-weather-cell-radius", "15");
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));
    expect(weather?.cells[0]?.radiusNm).toBe(15);

    fireEvent.click(screen.getByTestId("fps-weather-cell-remove-1"));
    expect(weather?.cells).toHaveLength(1);

    fireEvent.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather).toBeUndefined();
  });

  it("adds wind levels sorted ascending", () => {
    let weather: ScenarioWeatherBlock | undefined;
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-wind-add"));
    fillValidWind({ altitudeFt: "10000", directionDeg: "180", speedKt: "25" });
    fireEvent.click(screen.getByTestId("fps-weather-wind-save"));

    fireEvent.click(screen.getByTestId("fps-weather-wind-add"));
    fillValidWind({ altitudeFt: "0", directionDeg: "270", speedKt: "10" });
    fireEvent.click(screen.getByTestId("fps-weather-wind-save"));

    expect(weather?.windProfile?.map((level) => level.altitudeFt)).toEqual([
      0, 10000,
    ]);
    const list = screen.getByTestId("fps-weather-wind-list");
    const rows = within(list).getAllByTestId(/fps-weather-wind-row-/);
    expect(rows[0]).toHaveTextContent("0 ft");
    expect(rows[1]).toHaveTextContent("10000 ft");
  });

  it("blocks duplicate wind altitudes and can clear the profile", () => {
    let weather: ScenarioWeatherBlock | undefined = {
      cells: [],
      windProfile: [
        { altitudeFt: 0, directionDeg: 270, speedKt: 10 },
        { altitudeFt: 10000, directionDeg: 180, speedKt: 25 },
      ],
    };
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-wind-add"));
    fillValidWind({ altitudeFt: "0", directionDeg: "90", speedKt: "5" });
    fireEvent.click(screen.getByTestId("fps-weather-wind-save"));
    expect(
      screen.getByText(
        translate("ja", "fps.weather.error.altitudeNotAscending")
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("fps-weather-wind-cancel"));
    fireEvent.click(screen.getByTestId("fps-weather-wind-remove-0"));
    fireEvent.click(screen.getByTestId("fps-weather-wind-remove-0"));
    expect(weather).toBeUndefined();
  });

  it("keeps SAVE bound to the edited cell after removing a lower-index row", () => {
    let weather: ScenarioWeatherBlock | undefined = {
      cells: [
        {
          latitude: 35.1,
          longitude: 139.1,
          radiusNm: 10,
          intensity: "LIGHT",
        },
        {
          latitude: 35.2,
          longitude: 139.2,
          radiusNm: 22,
          intensity: "MODERATE",
        },
        {
          latitude: 35.3,
          longitude: 139.3,
          radiusNm: 30,
          intensity: "HEAVY",
        },
      ],
    };
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-1"));
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    fireEvent.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather?.cells.map((cell) => cell.latitude)).toEqual([35.2, 35.3]);
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    setField("fps-weather-cell-radius", "44");
    fireEvent.click(screen.getByTestId("fps-weather-cell-save"));
    expect(weather?.cells).toEqual([
      {
        latitude: 35.2,
        longitude: 139.2,
        radiusNm: 44,
        intensity: "MODERATE",
      },
      {
        latitude: 35.3,
        longitude: 139.3,
        radiusNm: 30,
        intensity: "HEAVY",
      },
    ]);
  });

  it("keeps the open editor usable after removing a lower-index row", () => {
    let weather: ScenarioWeatherBlock | undefined = {
      cells: [
        {
          latitude: 35.1,
          longitude: 139.1,
          radiusNm: 10,
          intensity: "LIGHT",
        },
        {
          latitude: 35.2,
          longitude: 139.2,
          radiusNm: 22,
          intensity: "MODERATE",
        },
      ],
    };
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-1"));
    fireEvent.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather?.cells).toHaveLength(1);
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    fireEvent.click(screen.getByTestId("fps-weather-cell-cancel"));
    expect(screen.getByTestId("fps-weather-cell-add")).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("fps-weather-cell-add"));
    expect(screen.getByTestId("fps-weather-cell-new-form")).toBeInTheDocument();
  });

  it("closes the editor when an imported scenario no longer contains the edited row", () => {
    let weather: ScenarioWeatherBlock | undefined = {
      cells: [
        {
          latitude: 35.1,
          longitude: 139.1,
          radiusNm: 10,
          intensity: "LIGHT",
        },
        {
          latitude: 35.2,
          longitude: 139.2,
          radiusNm: 22,
          intensity: "MODERATE",
        },
      ],
    };
    const onChange = jest.fn();
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-1"));
    expect(screen.getByTestId("fps-weather-cell-latitude")).toBeInTheDocument();
    weather = {
      cells: [
        {
          latitude: 34.0,
          longitude: 140.0,
          radiusNm: 5,
          intensity: "HEAVY",
        },
      ],
    };
    rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    expect(
      screen.queryByTestId("fps-weather-cell-latitude")
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("fps-weather-cell-add")).not.toBeDisabled();
  });

  it("keeps focus on a cell draft field across parent re-render", () => {
    let weather: ScenarioWeatherBlock | undefined = {
      cells: [
        {
          latitude: 35.5,
          longitude: 139.8,
          radiusNm: 10,
          intensity: "MODERATE",
        },
      ],
    };
    const onChange = jest.fn();
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );
    fireEvent.click(screen.getByTestId("fps-weather-cell-edit-0"));
    const input = screen.getByTestId("fps-weather-cell-latitude");
    input.focus();
    expect(input).toHaveFocus();
    weather = {
      cells: [
        {
          latitude: 35.5,
          longitude: 139.8,
          radiusNm: 10,
          intensity: "MODERATE",
        },
      ],
    };
    rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveFocus();
  });

  it("toggles PLACE ON MAP selection and keeps a single selected cell", async () => {
    const user = userEvent.setup();
    const weather: ScenarioWeatherBlock = {
      cells: [
        {
          latitude: 35.5,
          longitude: 139.8,
          radiusNm: 10,
          intensity: "MODERATE",
        },
        {
          latitude: 35.6,
          longitude: 139.9,
          radiusNm: 12,
          intensity: "HEAVY",
        },
      ],
    };
    const onSelectedCellIndexChange = jest.fn();
    const { rerender } = renderWithLocale(
      <WeatherEditor
        weather={weather}
        onChange={jest.fn()}
        selectedCellIndex={null}
        onSelectedCellIndexChange={onSelectedCellIndexChange}
      />
    );
    await user.click(screen.getByTestId("fps-weather-cell-place-0"));
    expect(onSelectedCellIndexChange).toHaveBeenLastCalledWith(0);
    rerender(
      <WeatherEditor
        weather={weather}
        onChange={jest.fn()}
        selectedCellIndex={0}
        onSelectedCellIndexChange={onSelectedCellIndexChange}
      />
    );
    expect(screen.getByTestId("fps-weather-cell-place-0")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(screen.getByTestId("fps-weather-cell-place-1"));
    expect(onSelectedCellIndexChange).toHaveBeenLastCalledWith(1);
    rerender(
      <WeatherEditor
        weather={weather}
        onChange={jest.fn()}
        selectedCellIndex={1}
        onSelectedCellIndexChange={onSelectedCellIndexChange}
      />
    );
    await user.click(screen.getByTestId("fps-weather-cell-place-1"));
    expect(onSelectedCellIndexChange).toHaveBeenLastCalledWith(null);
  });

  it("clears PLACE ON MAP selection on Escape and on remove", async () => {
    const user = userEvent.setup();
    const weather: ScenarioWeatherBlock = {
      cells: [
        {
          latitude: 35.5,
          longitude: 139.8,
          radiusNm: 10,
          intensity: "MODERATE",
        },
        {
          latitude: 35.6,
          longitude: 139.9,
          radiusNm: 12,
          intensity: "HEAVY",
        },
      ],
    };
    const onSelectedCellIndexChange = jest.fn();
    const onChange = jest.fn();
    renderWithLocale(
      <WeatherEditor
        weather={weather}
        onChange={onChange}
        selectedCellIndex={1}
        onSelectedCellIndexChange={onSelectedCellIndexChange}
      />
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onSelectedCellIndexChange).toHaveBeenCalledWith(null);
    onSelectedCellIndexChange.mockClear();
    await user.click(screen.getByTestId("fps-weather-cell-remove-1"));
    expect(onSelectedCellIndexChange).toHaveBeenCalledWith(null);
    expect(onChange).toHaveBeenCalled();
  });

  it("keeps the same cell selected after removing an earlier cell", async () => {
    const user = userEvent.setup();
    const weather: ScenarioWeatherBlock = {
      cells: [
        {
          latitude: 35.5,
          longitude: 139.8,
          radiusNm: 10,
          intensity: "MODERATE",
        },
        {
          latitude: 35.6,
          longitude: 139.9,
          radiusNm: 12,
          intensity: "HEAVY",
        },
        {
          latitude: 35.7,
          longitude: 140.0,
          radiusNm: 8,
          intensity: "LIGHT",
        },
      ],
    };
    const onSelectedCellIndexChange = jest.fn();
    renderWithLocale(
      <WeatherEditor
        weather={weather}
        onChange={jest.fn()}
        selectedCellIndex={2}
        onSelectedCellIndexChange={onSelectedCellIndexChange}
      />
    );
    await user.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(onSelectedCellIndexChange).toHaveBeenCalledWith(1);
  });
});
