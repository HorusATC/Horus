import React from "react";
import { render, screen } from "@testing-library/react";
import ControllerPage from "./page";

jest.mock("@/components/radarCanvas", () => ({
  __esModule: true,
  default: () => <div data-testid="radar-canvas">radar</div>,
}));

jest.mock("@/components/conflictSummaryStrip", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/atisPanel", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/radarLeftAlertStack", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/separationViolationAlerts", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/controllerSidePanel", () => ({
  __esModule: true,
  default: () => (
    <div data-testid="controller-side-panel">ControllerSidePanel</div>
  ),
}));

describe("ControllerPage wiring", () => {
  it("renders ControllerSidePanel in the controller page layout", () => {
    render(<ControllerPage />);
    expect(screen.getByTestId("controller-side-panel")).toBeInTheDocument();
    expect(screen.getByTestId("radar-canvas")).toBeInTheDocument();
  });
});
