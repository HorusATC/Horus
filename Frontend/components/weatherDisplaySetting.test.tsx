import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WeatherDisplaySetting from "@/components/weatherDisplaySetting";
import {
  WeatherDisplaySettingProvider,
  useWeatherDisplaySetting,
} from "@/context/weatherDisplaySettingContext";

function EnabledProbe() {
  const { enabled } = useWeatherDisplaySetting();
  return <span data-testid="enabled-state">{enabled ? "on" : "off"}</span>;
}

function AltitudeBandProbe() {
  const { altitudeBand } = useWeatherDisplaySetting();
  return <span data-testid="altitude-band-state">{altitudeBand}</span>;
}

describe("WeatherDisplaySetting", () => {
  it("defaults to on", () => {
    render(
      <WeatherDisplaySettingProvider>
        <WeatherDisplaySetting />
        <EnabledProbe />
        <AltitudeBandProbe />
      </WeatherDisplaySettingProvider>
    );
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeChecked();
    expect(screen.getByTestId("enabled-state")).toHaveTextContent("on");
    expect(screen.getByText("WEATHER CELLS:")).toBeInTheDocument();
    expect(screen.getByText("SHOW")).toBeInTheDocument();
    expect(screen.getByLabelText("ALTITUDE BAND:")).toHaveValue("ALL");
    expect(screen.getByTestId("altitude-band-state")).toHaveTextContent("ALL");
  });

  it("toggles off when unchecked", async () => {
    const user = userEvent.setup();
    render(
      <WeatherDisplaySettingProvider>
        <WeatherDisplaySetting embedded />
        <EnabledProbe />
      </WeatherDisplaySettingProvider>
    );
    await act(async () => {
      await user.click(screen.getByRole("checkbox"));
    });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByTestId("enabled-state")).toHaveTextContent("off");
    expect(screen.queryByLabelText("ALTITUDE BAND:")).not.toBeInTheDocument();
  });

  it("changes the altitude band from the select", async () => {
    const user = userEvent.setup();
    render(
      <WeatherDisplaySettingProvider>
        <WeatherDisplaySetting embedded />
        <AltitudeBandProbe />
      </WeatherDisplaySettingProvider>
    );
    const select = screen.getByLabelText("ALTITUDE BAND:");
    await act(async () => {
      await user.selectOptions(select, "SFC_10000");
    });
    expect(select).toHaveValue("SFC_10000");
    expect(screen.getByTestId("altitude-band-state")).toHaveTextContent(
      "SFC_10000"
    );
    expect(
      screen.getByRole("option", { name: "SFC–10000" })
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "FL400+" })).toBeInTheDocument();
  });

  it("hides the wind profile readout when levels are empty", () => {
    render(
      <WeatherDisplaySettingProvider>
        <WeatherDisplaySetting />
      </WeatherDisplaySettingProvider>
    );
    expect(
      screen.queryByTestId("wind-profile-readout")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("WIND PROFILE:")).not.toBeInTheDocument();
  });

  it("renders ascending wind profile lines when levels are present", () => {
    function SeedWindProfile() {
      const { setWindProfile } = useWeatherDisplaySetting();
      React.useEffect(() => {
        setWindProfile([
          { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
          { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
        ]);
      }, [setWindProfile]);
      return null;
    }
    render(
      <WeatherDisplaySettingProvider>
        <SeedWindProfile />
        <WeatherDisplaySetting embedded />
      </WeatherDisplaySettingProvider>
    );
    const readout = screen.getByTestId("wind-profile-readout");
    expect(readout).toHaveTextContent("WIND PROFILE:");
    expect(readout).toHaveTextContent("3000ft 240° 15kt");
    expect(readout).toHaveTextContent("10000ft 270° 40kt");
    expect(screen.queryByDisplayValue(/3000/)).not.toBeInTheDocument();
    const lines = readout.querySelectorAll("div");
    expect(lines[1]).toHaveTextContent("3000ft 240° 15kt");
    expect(lines[2]).toHaveTextContent("10000ft 270° 40kt");
  });

  it("keeps the same wind profile reference when content is unchanged", () => {
    const held: { current: unknown } = { current: null };
    function Probe() {
      const { windProfile, setWindProfile } = useWeatherDisplaySetting();
      held.current = windProfile;
      return (
        <button
          type="button"
          onClick={() =>
            setWindProfile([
              { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
            ])
          }
        >
          seed
        </button>
      );
    }
    render(
      <WeatherDisplaySettingProvider>
        <Probe />
      </WeatherDisplaySettingProvider>
    );
    act(() => {
      screen.getByRole("button", { name: "seed" }).click();
    });
    const first = held.current;
    act(() => {
      screen.getByRole("button", { name: "seed" }).click();
    });
    expect(held.current).toBe(first);
  });
});
