import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import WeatherAlertBanner from "./weatherAlertBanner";

function locationRow(
  callsign: string,
  weatherAlert: { intensity: string; trigger: string } | null
) {
  return {
    callsign,
    weatherAlert,
  };
}

describe("WeatherAlertBanner", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    view = null;
    jest.spyOn(global, "fetch").mockReset();
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.restoreAllMocks();
  });

  it("renders sorted weather alert rows", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          locationRow("ANA45", { intensity: "EXTREME", trigger: "PREDICTED" }),
          locationRow("JAL123", { intensity: "HEAVY", trigger: "INSIDE" }),
        ]),
    });

    view = render(<WeatherAlertBanner />);

    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("WX");
    expect(status).toHaveTextContent("JAL123 INSIDE HEAVY");
    expect(status).toHaveTextContent("ANA45 PREDICTED EXTREME");
    expect(status.textContent?.indexOf("JAL123")).toBeLessThan(
      status.textContent?.indexOf("ANA45") ?? -1
    );
  });

  it("renders nothing when there are no weather alerts", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          locationRow("JAL1", null),
          locationRow("ANA1", {
            intensity: "LIGHT",
            trigger: "INSIDE",
          }),
        ]),
    });

    view = render(<WeatherAlertBanner />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByRole("status")).toBeNull();
    expect(view?.container).toBeEmptyDOMElement();
  });

  it("shows overflow count beyond five rows", async () => {
    const rows = Array.from({ length: 7 }, (_, i) =>
      locationRow(`AC${i}`, { intensity: "MODERATE", trigger: "INSIDE" })
    );
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(rows),
    });

    view = render(<WeatherAlertBanner />);

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("+2 more");
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("AC0 INSIDE MODERATE");
    expect(status).toHaveTextContent("AC4 INSIDE MODERATE");
    expect(status).not.toHaveTextContent("AC5 INSIDE MODERATE");
  });
});
