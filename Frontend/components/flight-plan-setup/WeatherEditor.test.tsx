import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { resetWeatherRowIdCounterForTests } from "@/utility/scenario/scenarioWeatherDraft";
import { WeatherEditor } from "./WeatherEditor";
import type { ScenarioWeatherBlock } from "@/utility/scenario/scenarioWeatherDraft";

describe("WeatherEditor", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
  });

  it("adds, edits, and removes weather cells with validation", async () => {
    const user = userEvent.setup();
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
    await user.click(screen.getByTestId("fps-weather-cell-add"));
    await user.clear(screen.getByTestId("fps-weather-cell-latitude"));
    await user.type(screen.getByTestId("fps-weather-cell-latitude"), "91");
    await user.click(screen.getByTestId("fps-weather-cell-save"));
    expect(
      screen.getByText(translate("ja", "fps.weather.error.latitude"))
    ).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    await user.clear(screen.getByTestId("fps-weather-cell-latitude"));
    await user.type(screen.getByTestId("fps-weather-cell-latitude"), "35.55");
    await user.clear(screen.getByTestId("fps-weather-cell-longitude"));
    await user.type(screen.getByTestId("fps-weather-cell-longitude"), "139.78");
    await user.clear(screen.getByTestId("fps-weather-cell-radius"));
    await user.type(screen.getByTestId("fps-weather-cell-radius"), "10");
    await user.selectOptions(
      screen.getByTestId("fps-weather-cell-intensity"),
      "HEAVY"
    );
    await user.clear(screen.getByTestId("fps-weather-cell-drift-speed"));
    await user.type(screen.getByTestId("fps-weather-cell-drift-speed"), "20");
    await user.clear(screen.getByTestId("fps-weather-cell-drift-heading"));
    await user.type(screen.getByTestId("fps-weather-cell-drift-heading"), "90");
    await user.click(screen.getByTestId("fps-weather-cell-save"));

    expect(onChange).toHaveBeenCalled();
    expect(weather?.cells).toHaveLength(1);
    expect(weather?.cells[0]?.intensity).toBe("HEAVY");
    expect(weather?.cells[0]?.driftSpeedKt).toBe(20);

    await user.click(screen.getByTestId("fps-weather-cell-add"));
    await user.clear(screen.getByTestId("fps-weather-cell-latitude"));
    await user.type(screen.getByTestId("fps-weather-cell-latitude"), "35.6");
    await user.clear(screen.getByTestId("fps-weather-cell-longitude"));
    await user.type(screen.getByTestId("fps-weather-cell-longitude"), "139.9");
    await user.clear(screen.getByTestId("fps-weather-cell-radius"));
    await user.type(screen.getByTestId("fps-weather-cell-radius"), "8");
    await user.click(screen.getByTestId("fps-weather-cell-save"));
    expect(weather?.cells).toHaveLength(2);

    await user.click(screen.getByTestId("fps-weather-cell-edit-0"));
    await user.clear(screen.getByTestId("fps-weather-cell-radius"));
    await user.type(screen.getByTestId("fps-weather-cell-radius"), "15");
    await user.click(screen.getByTestId("fps-weather-cell-save"));
    expect(weather?.cells[0]?.radiusNm).toBe(15);

    await user.click(screen.getByTestId("fps-weather-cell-remove-1"));
    expect(weather?.cells).toHaveLength(1);

    await user.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather).toBeUndefined();
  });

  it("adds wind levels sorted ascending and blocks duplicate altitudes", async () => {
    const user = userEvent.setup();
    let weather: ScenarioWeatherBlock | undefined;
    const onChange = jest.fn((next: ScenarioWeatherBlock | undefined) => {
      weather = next;
      rerender(<WeatherEditor weather={weather} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <WeatherEditor weather={weather} onChange={onChange} />
    );

    await user.click(screen.getByTestId("fps-weather-wind-add"));
    await user.clear(screen.getByTestId("fps-weather-wind-altitude"));
    await user.type(screen.getByTestId("fps-weather-wind-altitude"), "10000");
    await user.clear(screen.getByTestId("fps-weather-wind-direction"));
    await user.type(screen.getByTestId("fps-weather-wind-direction"), "180");
    await user.clear(screen.getByTestId("fps-weather-wind-speed"));
    await user.type(screen.getByTestId("fps-weather-wind-speed"), "25");
    await user.click(screen.getByTestId("fps-weather-wind-save"));

    await user.click(screen.getByTestId("fps-weather-wind-add"));
    await user.clear(screen.getByTestId("fps-weather-wind-altitude"));
    await user.type(screen.getByTestId("fps-weather-wind-altitude"), "0");
    await user.clear(screen.getByTestId("fps-weather-wind-direction"));
    await user.type(screen.getByTestId("fps-weather-wind-direction"), "270");
    await user.clear(screen.getByTestId("fps-weather-wind-speed"));
    await user.type(screen.getByTestId("fps-weather-wind-speed"), "10");
    await user.click(screen.getByTestId("fps-weather-wind-save"));

    expect(weather?.windProfile?.map((level) => level.altitudeFt)).toEqual([
      0, 10000,
    ]);
    const list = screen.getByTestId("fps-weather-wind-list");
    const rows = within(list).getAllByTestId(/fps-weather-wind-row-/);
    expect(rows[0]).toHaveTextContent("0 ft");
    expect(rows[1]).toHaveTextContent("10000 ft");

    await user.click(screen.getByTestId("fps-weather-wind-add"));
    await user.clear(screen.getByTestId("fps-weather-wind-altitude"));
    await user.type(screen.getByTestId("fps-weather-wind-altitude"), "0");
    await user.click(screen.getByTestId("fps-weather-wind-save"));
    expect(
      screen.getByText(
        translate("ja", "fps.weather.error.altitudeNotAscending")
      )
    ).toBeInTheDocument();

    await user.click(screen.getByTestId("fps-weather-wind-cancel"));
    await user.click(screen.getByTestId("fps-weather-wind-remove-0"));
    await user.click(screen.getByTestId("fps-weather-wind-remove-0"));
    expect(weather).toBeUndefined();
  });

  it("keeps SAVE bound to the edited cell after removing a lower-index row", async () => {
    const user = userEvent.setup();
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

    await user.click(screen.getByTestId("fps-weather-cell-edit-1"));
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    await user.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather?.cells.map((cell) => cell.latitude)).toEqual([35.2, 35.3]);
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    await user.clear(screen.getByTestId("fps-weather-cell-radius"));
    await user.type(screen.getByTestId("fps-weather-cell-radius"), "44");
    await user.click(screen.getByTestId("fps-weather-cell-save"));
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

  it("keeps the open editor usable after removing a lower-index row", async () => {
    const user = userEvent.setup();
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

    await user.click(screen.getByTestId("fps-weather-cell-edit-1"));
    await user.click(screen.getByTestId("fps-weather-cell-remove-0"));
    expect(weather?.cells).toHaveLength(1);
    expect(screen.getByTestId("fps-weather-cell-latitude")).toHaveValue("35.2");
    await user.click(screen.getByTestId("fps-weather-cell-cancel"));
    expect(screen.getByTestId("fps-weather-cell-add")).not.toBeDisabled();
    await user.click(screen.getByTestId("fps-weather-cell-add"));
    expect(screen.getByTestId("fps-weather-cell-new-form")).toBeInTheDocument();
  });

  it("closes the editor when an imported scenario no longer contains the edited row", async () => {
    const user = userEvent.setup();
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

    await user.click(screen.getByTestId("fps-weather-cell-edit-1"));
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

  it("keeps focus on a cell draft field across parent re-render", async () => {
    const user = userEvent.setup();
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
    await user.click(screen.getByTestId("fps-weather-cell-edit-0"));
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
});
