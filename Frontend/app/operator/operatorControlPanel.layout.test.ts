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

  it("places ScheduledSpawnsPanel then AutoSpawnPanel between SimulationControlButtons and SessionRecordingPanel", () => {
    const settingsArea = source.indexOf("{/* Settings Area */}");
    const simulation = source.indexOf(
      "<SimulationControlButtons",
      settingsArea
    );
    const scheduled = source.indexOf("<ScheduledSpawnsPanel", settingsArea);
    const autoSpawn = source.indexOf("<AutoSpawnPanel", settingsArea);
    const session = source.indexOf("<SessionRecordingPanel", settingsArea);
    const weather = source.indexOf("<WeatherCellsPanel", settingsArea);
    const windProfile = source.indexOf("<WindProfilePanel", settingsArea);
    const settingsClose = source.indexOf("</div>", windProfile);
    expect(simulation).toBeGreaterThan(settingsArea);
    expect(scheduled).toBeGreaterThan(simulation);
    expect(autoSpawn).toBeGreaterThan(scheduled);
    expect(session).toBeGreaterThan(autoSpawn);
    expect(weather).toBeGreaterThan(session);
    expect(windProfile).toBeGreaterThan(weather);
    expect(settingsClose).toBeGreaterThan(windProfile);
  });

  it("places WeatherCellsPanel immediately after SessionRecordingPanel", () => {
    const settingsArea = source.indexOf("{/* Settings Area */}");
    const session = source.indexOf("<SessionRecordingPanel", settingsArea);
    const weather = source.indexOf("<WeatherCellsPanel", settingsArea);
    expect(session).toBeGreaterThan(settingsArea);
    expect(weather).toBeGreaterThan(session);
    const sessionTagEnd = source.indexOf("/>", session);
    expect(sessionTagEnd).toBeGreaterThan(session);
    expect(source.slice(sessionTagEnd + 2, weather).trim()).toBe("");
    expect(source).toMatch(/from "@\/components\/weatherCellsPanel"/);
  });

  it("places WindProfilePanel immediately after WeatherCellsPanel", () => {
    const settingsArea = source.indexOf("{/* Settings Area */}");
    const weather = source.indexOf("<WeatherCellsPanel", settingsArea);
    const windProfile = source.indexOf("<WindProfilePanel", settingsArea);
    expect(weather).toBeGreaterThan(settingsArea);
    expect(windProfile).toBeGreaterThan(weather);
    const weatherTagEnd = source.indexOf("/>", weather);
    expect(weatherTagEnd).toBeGreaterThan(weather);
    expect(source.slice(weatherTagEnd + 2, windProfile).trim()).toBe("");
    expect(source).toMatch(/from "@\/components\/windProfilePanel"/);
  });

  it("imports ScheduledSpawnsPanel on Operator and not on Controller side panel", () => {
    expect(source).toMatch(/from "@\/components\/scheduledSpawnsPanel"/);
    const controllerPath = path.join(
      __dirname,
      "../../components/controllerSidePanel.tsx"
    );
    const controllerSource = fs.readFileSync(controllerPath, "utf8");
    expect(controllerSource).not.toMatch(/ScheduledSpawnsPanel/);
    expect(controllerSource).not.toMatch(/scheduledSpawnsPanel/);
  });

  it("imports AutoSpawnPanel on Operator and not on Controller side panel", () => {
    expect(source).toMatch(/from "@\/components\/autoSpawnPanel"/);
    const controllerPath = path.join(
      __dirname,
      "../../components/controllerSidePanel.tsx"
    );
    const controllerSource = fs.readFileSync(controllerPath, "utf8");
    expect(controllerSource).not.toMatch(/AutoSpawnPanel/);
    expect(controllerSource).not.toMatch(/autoSpawnPanel/);
  });

  it("keeps SessionRecordingPanel root free of absolute/fixed/sticky/justify-between", () => {
    const panelPath = path.join(
      __dirname,
      "../../components/sessionRecordingPanel.tsx"
    );
    const panelSource = fs.readFileSync(panelPath, "utf8");
    const rootMatch = panelSource.match(
      /data-testid="session-recording-panel"[\s\S]*?className="([^"]+)"/
    );
    expect(rootMatch).not.toBeNull();
    const className = rootMatch?.[1] ?? "";
    expect(className).not.toMatch(/\babsolute\b/);
    expect(className).not.toMatch(/\bfixed\b/);
    expect(className).not.toMatch(/\bsticky\b/);
    expect(className).not.toMatch(/justify-between/);
  });

  it("does not import SessionRecordingPanel on the Controller side panel", () => {
    const controllerPath = path.join(
      __dirname,
      "../../components/controllerSidePanel.tsx"
    );
    const controllerSource = fs.readFileSync(controllerPath, "utf8");
    expect(controllerSource).not.toMatch(/SessionRecordingPanel/);
    expect(controllerSource).not.toMatch(/sessionRecordingPanel/);
  });

  it("does not import WeatherCellsPanel on the Controller side panel", () => {
    const controllerPath = path.join(
      __dirname,
      "../../components/controllerSidePanel.tsx"
    );
    const controllerSource = fs.readFileSync(controllerPath, "utf8");
    expect(controllerSource).not.toMatch(/WeatherCellsPanel/);
    expect(controllerSource).not.toMatch(/weatherCellsPanel/);
  });

  it("does not import WindProfilePanel on the Controller side panel", () => {
    const controllerPath = path.join(
      __dirname,
      "../../components/controllerSidePanel.tsx"
    );
    const controllerSource = fs.readFileSync(controllerPath, "utf8");
    expect(controllerSource).not.toMatch(/WindProfilePanel/);
    expect(controllerSource).not.toMatch(/windProfilePanel/);
  });
});
