import React from "react";
import { render } from "@testing-library/react";
import ControllerSidePanel from "./controllerSidePanel";

jest.mock("@/components/selectedCallsignDisplay", () => ({
  __esModule: true,
  default: () => <div data-testid="selected-callsign">callsign</div>,
}));

jest.mock("@/components/selectedAircraftConflictsPanel", () => ({
  __esModule: true,
  default: () => <div data-testid="conflicts-panel">conflicts</div>,
}));

jest.mock("@/components/flightPlanDisplay", () => ({
  __esModule: true,
  default: () => <div data-testid="flight-plan">flight plan</div>,
}));

jest.mock("@/components/instructionMemo", () => ({
  __esModule: true,
  default: () => <div data-testid="instruction-memo">Instruction memo</div>,
}));

jest.mock("@/components/routeInfoDisplaySetting", () => ({
  __esModule: true,
  default: () => <div data-testid="route-settings">ROUTE DISPLAY SETTINGS</div>,
}));

jest.mock("@/components/radarViewSetting", () => ({
  __esModule: true,
  default: () => <div data-testid="radar-settings">RADAR DISPLAY</div>,
}));

jest.mock("@/components/dataBlockDisplaySetting", () => ({
  __esModule: true,
  default: () => <div data-testid="datablock-settings">DATA BLOCK</div>,
}));

describe("ControllerSidePanel layout contract", () => {
  it("does not use justify-between on the panel root", () => {
    render(<ControllerSidePanel />);
    const root = document.querySelector(
      '[data-testid="controller-side-panel"]'
    );
    expect(root).toBeTruthy();
    const className = root!.className;
    expect(className.includes("justify-between")).toBe(false);
    expect(className).toMatch(/\bflex\b/);
    expect(className).toMatch(/\bflex-col\b/);
    expect(className).toMatch(/\boverflow-y-auto\b/);
  });

  it("places #settingArea after Instruction memo as a later sibling in the scroll column", () => {
    render(<ControllerSidePanel />);
    const root = document.querySelector(
      '[data-testid="controller-side-panel"]'
    );
    expect(root).toBeTruthy();

    const memo = root!.querySelector('[data-testid="instruction-memo"]');
    const settingArea = root!.querySelector("#settingArea");
    expect(memo).toBeTruthy();
    expect(settingArea).toBeTruthy();

    expect(settingArea!.parentElement).toBe(root);
    expect(memo!.closest('[data-testid="controller-side-panel"]')).toBe(root);

    const position = memo!.compareDocumentPosition(settingArea!);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(position & Node.DOCUMENT_POSITION_PRECEDING).toBeFalsy();

    const style = (settingArea as HTMLElement).style;
    expect(style.position).not.toBe("absolute");
    expect(style.position).not.toBe("fixed");
    expect(style.position).not.toBe("sticky");

    const className = (settingArea as HTMLElement).className;
    expect(className).not.toMatch(/\babsolute\b/);
    expect(className).not.toMatch(/\bfixed\b/);
    expect(className).not.toMatch(/\bsticky\b/);
    expect(className).toMatch(/\bmt-auto\b/);
  });

  it("keeps settings inside #settingArea after the memo block, not nested above it", () => {
    render(<ControllerSidePanel />);
    const settingArea = document.querySelector("#settingArea");
    const memo = document.querySelector('[data-testid="instruction-memo"]');
    const routeSettings = document.querySelector(
      '[data-testid="route-settings"]'
    );
    const radarSettings = document.querySelector(
      '[data-testid="radar-settings"]'
    );
    const datablockSettings = document.querySelector(
      '[data-testid="datablock-settings"]'
    );
    expect(settingArea).toBeInstanceOf(HTMLElement);
    expect(memo).toBeInstanceOf(HTMLElement);
    expect(routeSettings).toBeInstanceOf(HTMLElement);
    expect(radarSettings).toBeInstanceOf(HTMLElement);
    expect(datablockSettings).toBeInstanceOf(HTMLElement);

    expect(settingArea!.contains(routeSettings)).toBe(true);
    expect(settingArea!.contains(radarSettings)).toBe(true);
    expect(settingArea!.contains(datablockSettings)).toBe(true);
    expect(settingArea!.contains(memo)).toBe(false);
    expect(memo!.contains(settingArea)).toBe(false);
  });
});
