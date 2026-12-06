import fs from "fs";
import path from "path";

/**
 * Pins Operator right-panel layout as out of scope for the Controller
 * settings-overlap fix: settings stay in the same scroll column without
 * justify-between docking (see spec/20261206-controller-settings-overlap).
 */
describe("Operator control panel layout (unchanged contract)", () => {
  const source = fs.readFileSync(path.join(__dirname, "page.tsx"), "utf8");

  const controlPanelBlock = (() => {
    const start = source.indexOf("controlPanel");
    expect(start).toBeGreaterThanOrEqual(0);
    return source.slice(start, start + 900);
  })();

  it("does not dock settings with justify-between on the Operator controlPanel", () => {
    expect(controlPanelBlock).toMatch(/controlPanel/);
    expect(controlPanelBlock.includes("justify-between")).toBe(false);
  });

  it("keeps settings after primary controls in the same scroll column source order", () => {
    const controlAircraft = source.indexOf("<ControlAircraft");
    const settingsArea = source.indexOf("{/* Settings Area */}");
    const settings = source.indexOf(
      "<RouteInfoDisplaySetting />",
      settingsArea
    );
    expect(controlAircraft).toBeGreaterThanOrEqual(0);
    expect(settingsArea).toBeGreaterThan(controlAircraft);
    expect(settings).toBeGreaterThan(settingsArea);
  });
});
