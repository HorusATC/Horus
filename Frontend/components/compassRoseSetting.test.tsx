import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CompassRoseSetting from "@/components/compassRoseSetting";
import {
  CompassRoseSettingProvider,
  useCompassRoseSetting,
} from "@/context/compassRoseSettingContext";

function EnabledProbe() {
  const { enabled } = useCompassRoseSetting();
  return <span data-testid="enabled-state">{enabled ? "on" : "off"}</span>;
}

describe("CompassRoseSetting", () => {
  it("defaults to on", () => {
    render(
      <CompassRoseSettingProvider>
        <CompassRoseSetting />
        <EnabledProbe />
      </CompassRoseSettingProvider>
    );
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeChecked();
    expect(screen.getByTestId("enabled-state")).toHaveTextContent("on");
  });

  it("toggles off when unchecked", async () => {
    const user = userEvent.setup();
    render(
      <CompassRoseSettingProvider>
        <CompassRoseSetting embedded />
        <EnabledProbe />
      </CompassRoseSettingProvider>
    );
    await act(async () => {
      await user.click(screen.getByRole("checkbox"));
    });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByTestId("enabled-state")).toHaveTextContent("off");
  });
});
