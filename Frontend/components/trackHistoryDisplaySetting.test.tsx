import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TrackHistoryDisplaySetting from "@/components/trackHistoryDisplaySetting";
import {
  TrackHistoryDisplaySettingProvider,
  useTrackHistoryDisplaySetting,
} from "@/context/trackHistoryDisplaySettingContext";

function SettingProbe() {
  const { trackHistoryDisplaySetting } = useTrackHistoryDisplaySetting();
  return (
    <span data-testid="setting-state">
      {trackHistoryDisplaySetting.count}:
      {trackHistoryDisplaySetting.intervalSec}
    </span>
  );
}

describe("TrackHistoryDisplaySetting", () => {
  it("defaults to 3 dots and 10 seconds", () => {
    render(
      <TrackHistoryDisplaySettingProvider>
        <TrackHistoryDisplaySetting />
        <SettingProbe />
      </TrackHistoryDisplaySettingProvider>
    );
    expect(screen.getByLabelText("DOTS:")).toHaveValue("3");
    expect(screen.getByLabelText("INTERVAL:")).toHaveValue("10");
    expect(screen.getByTestId("setting-state")).toHaveTextContent("3:10");
  });

  it("updates count and interval via selects", async () => {
    const user = userEvent.setup();
    render(
      <TrackHistoryDisplaySettingProvider>
        <TrackHistoryDisplaySetting embedded />
        <SettingProbe />
      </TrackHistoryDisplaySettingProvider>
    );

    await act(async () => {
      await user.selectOptions(screen.getByLabelText("DOTS:"), "5");
    });
    await act(async () => {
      await user.selectOptions(screen.getByLabelText("INTERVAL:"), "20");
    });

    expect(screen.getByLabelText("DOTS:")).toHaveValue("5");
    expect(screen.getByLabelText("INTERVAL:")).toHaveValue("20");
    expect(screen.getByTestId("setting-state")).toHaveTextContent("5:20");
  });

  it("allows count 0 to hide dots", async () => {
    const user = userEvent.setup();
    render(
      <TrackHistoryDisplaySettingProvider>
        <TrackHistoryDisplaySetting embedded />
        <SettingProbe />
      </TrackHistoryDisplaySettingProvider>
    );
    await act(async () => {
      await user.selectOptions(screen.getByLabelText("DOTS:"), "0");
    });
    expect(screen.getByTestId("setting-state")).toHaveTextContent("0:10");
  });
});
