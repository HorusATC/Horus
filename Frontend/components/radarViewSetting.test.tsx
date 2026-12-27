import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RadarViewSetting from "@/components/radarViewSetting";
import { CenterCoordinateProvider } from "@/context/centerCoordinateContext";
import { DisplayRangeProvider } from "@/context/displayRangeContext";
import { RangeRingsSettingProvider } from "@/context/rangeRingsSettingContext";
import { CompassRoseSettingProvider } from "@/context/compassRoseSettingContext";
import { WeatherDisplaySettingProvider } from "@/context/weatherDisplaySettingContext";
import { TrackHistoryDisplaySettingProvider } from "@/context/trackHistoryDisplaySettingContext";
import { RblToolProvider } from "@/context/rblToolContext";
import { VelocityVectorLookaheadProvider } from "@/context/velocityVectorLookaheadContext";

function mount() {
  return render(
    <CenterCoordinateProvider>
      <DisplayRangeProvider>
        <RangeRingsSettingProvider>
          <CompassRoseSettingProvider>
            <WeatherDisplaySettingProvider>
              <TrackHistoryDisplaySettingProvider>
                <RblToolProvider>
                  <VelocityVectorLookaheadProvider>
                    <RadarViewSetting />
                  </VelocityVectorLookaheadProvider>
                </RblToolProvider>
              </TrackHistoryDisplaySettingProvider>
            </WeatherDisplaySettingProvider>
          </CompassRoseSettingProvider>
        </RangeRingsSettingProvider>
      </DisplayRangeProvider>
    </CenterCoordinateProvider>
  );
}

function summaryText(): string {
  return (
    screen.getByRole("button", { name: /RADAR DISPLAY/ }).textContent ?? ""
  );
}

function showCheckboxBeside(labelText: string): HTMLInputElement {
  const label = screen.getByText(labelText);
  const row = label.closest("div");
  const input = row?.querySelector('input[type="checkbox"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`missing SHOW checkbox for ${labelText}`);
  }
  return input;
}

describe("RadarViewSetting collapsed summary", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("shows the default English summary fragments", () => {
    mount();
    const text = summaryText();
    expect(text).toContain("RADAR DISPLAY");
    expect(text).toContain("RJTT, 400km, RINGS 10NM");
    expect(text).toContain("COMPASS ON");
    expect(text).toContain("WX ON");
    expect(text).toContain("TRACK 3/10s");
    expect(text).toContain("LOOKAHEAD 1min");
    expect(text).toContain("RBL OFF");
  });

  it("flips range rings, compass, weather, and RBL summary tokens", async () => {
    const user = userEvent.setup();
    mount();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: /RADAR DISPLAY/ }));
    });

    await act(async () => {
      await user.click(showCheckboxBeside("RANGE RINGS:"));
    });
    expect(summaryText()).toContain("RINGS OFF");

    await act(async () => {
      await user.click(showCheckboxBeside("COMPASS ROSE:"));
    });
    expect(summaryText()).toContain("COMPASS OFF");

    await act(async () => {
      await user.click(showCheckboxBeside("WEATHER CELLS:"));
    });
    expect(summaryText()).toContain("WX OFF");

    await act(async () => {
      await user.click(screen.getByRole("checkbox", { name: /TOOL/i }));
    });
    expect(summaryText()).toContain("RBL ON");
  });
});
