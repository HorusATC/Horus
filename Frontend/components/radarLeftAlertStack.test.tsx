import React from "react";
import { render, screen } from "@testing-library/react";
import RadarLeftAlertStack from "./radarLeftAlertStack";

jest.mock("@/components/msawAlertBanner", () => ({
  __esModule: true,
  default: () => <div data-testid="msaw-banner">MSAW</div>,
}));

jest.mock("@/components/weatherAlertBanner", () => ({
  __esModule: true,
  default: () => <div data-testid="wx-banner">WX</div>,
}));

describe("RadarLeftAlertStack", () => {
  it("renders weather banner without MSAW by default", () => {
    render(<RadarLeftAlertStack />);
    expect(screen.getByTestId("wx-banner")).toBeInTheDocument();
    expect(screen.queryByTestId("msaw-banner")).toBeNull();
  });

  it("stacks MSAW above weather when includeMsaw is set", () => {
    const { container } = render(<RadarLeftAlertStack includeMsaw />);
    expect(screen.getByTestId("msaw-banner")).toBeInTheDocument();
    expect(screen.getByTestId("wx-banner")).toBeInTheDocument();
    const stack = container.firstElementChild;
    expect(stack?.className).toContain("absolute");
    expect(stack?.className).toContain("top-14");
    expect(stack?.className).toContain("flex-col");
    const text = stack?.textContent ?? "";
    expect(text.indexOf("MSAW")).toBeLessThan(text.indexOf("WX"));
  });
});
