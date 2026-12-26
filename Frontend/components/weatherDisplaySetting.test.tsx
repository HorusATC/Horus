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

describe("WeatherDisplaySetting", () => {
  it("defaults to on", () => {
    render(
      <WeatherDisplaySettingProvider>
        <WeatherDisplaySetting />
        <EnabledProbe />
      </WeatherDisplaySettingProvider>
    );
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeChecked();
    expect(screen.getByTestId("enabled-state")).toHaveTextContent("on");
    expect(screen.getByText("気象セル:")).toBeInTheDocument();
    expect(screen.getByText("表示")).toBeInTheDocument();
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
  });
});
