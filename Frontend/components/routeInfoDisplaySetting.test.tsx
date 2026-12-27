import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RouteInfoDisplaySetting from "@/components/routeInfoDisplaySetting";
import { RouteInfoDisplaySettingProvider } from "@/context/routeInfoDisplaySettingContext";

function summaryText(): string {
  return (
    screen.getByRole("button", { name: /ROUTE DISPLAY SETTINGS/ })
      .textContent ?? ""
  );
}

describe("RouteInfoDisplaySetting collapsed summary", () => {
  it("joins active labels with a comma-space separator", () => {
    render(
      <RouteInfoDisplaySettingProvider>
        <RouteInfoDisplaySetting />
      </RouteInfoDisplaySettingProvider>
    );
    const text = summaryText();
    expect(text).toContain("Wpt Point, Nav Point, RNAV");
    expect(text).not.toContain("NONE");
  });

  it("shows NONE when every route display option is off", async () => {
    const user = userEvent.setup();
    render(
      <RouteInfoDisplaySettingProvider>
        <RouteInfoDisplaySetting />
      </RouteInfoDisplaySettingProvider>
    );
    await act(async () => {
      await user.click(
        screen.getByRole("button", { name: /ROUTE DISPLAY SETTINGS/ })
      );
    });
    for (const id of [
      "waypointPoint",
      "radioNavigationAidsPoint",
      "rnavRoute",
    ]) {
      const input = document.getElementById(id);
      if (!(input instanceof HTMLInputElement)) {
        throw new Error(`missing ${id}`);
      }
      if (input.checked) {
        await act(async () => {
          await user.click(input);
        });
      }
    }
    expect(summaryText()).toContain("NONE");
    expect(summaryText()).not.toMatch(/Wpt Point|Nav Point|RNAV/);
  });
});
