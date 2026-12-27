import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import WeatherAlertBanner from "./weatherAlertBanner";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

const bannerSetStateCalls: unknown[] = [];

jest.mock("react", () => {
  const actual = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    useState: ((initial: unknown) => {
      const [state, setState] = actual.useState(initial);
      return [
        state,
        (next: unknown) => {
          bannerSetStateCalls.push(next);
          setState(next as never);
        },
      ];
    }) as typeof actual.useState,
  };
});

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
    bannerSetStateCalls.length = 0;
    jest.useFakeTimers();
    jest.spyOn(global, "fetch").mockReset();
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  async function flushFetch() {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it("renders sorted weather alert rows with INSIDE then PREDICTED colours", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          locationRow("ANA45", { intensity: "EXTREME", trigger: "PREDICTED" }),
          locationRow("JAL123", { intensity: "HEAVY", trigger: "INSIDE" }),
        ]),
    });

    view = render(<WeatherAlertBanner />);
    await flushFetch();

    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });
    expect(global.fetch).toHaveBeenCalledWith("/api/aircraft/location/all", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("WX");
    expect(status).toHaveTextContent("JAL123 INSIDE HEAVY");
    expect(status).toHaveTextContent("ANA45 PREDICTED EXTREME");
    expect(status.textContent?.indexOf("JAL123")).toBeLessThan(
      status.textContent?.indexOf("ANA45") ?? -1
    );
    expect(status.className).toContain("border-atc-danger/70");
    expect(screen.getByText("JAL123 INSIDE HEAVY")).toHaveStyle({
      color: "#cf2222",
    });
    expect(screen.getByText("ANA45 PREDICTED EXTREME")).toHaveStyle({
      color: "#f59e0b",
    });
  });

  it("uses amber border when only PREDICTED rows are present", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          locationRow("ANA45", { intensity: "EXTREME", trigger: "PREDICTED" }),
        ]),
    });

    view = render(<WeatherAlertBanner />);
    await flushFetch();

    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });
    expect(screen.getByRole("status").className).toContain(
      "border-amber-500/70"
    );
    expect(screen.getByRole("status").className).not.toContain(
      "border-atc-danger/70"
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
    await flushFetch();

    expect(screen.queryByRole("status")).toBeNull();
    expect(view?.container).toBeEmptyDOMElement();
  });

  it("keeps the last banner when a later poll is not ok", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve([
            locationRow("JAL123", { intensity: "HEAVY", trigger: "INSIDE" }),
          ]),
      })
      .mockResolvedValue({
        ok: false,
        json: () =>
          Promise.resolve([
            locationRow("ANA45", {
              intensity: "EXTREME",
              trigger: "PREDICTED",
            }),
          ]),
      });

    view = render(<WeatherAlertBanner />);
    await flushFetch();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "JAL123 INSIDE HEAVY"
      );
    });

    await act(async () => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole("status")).toHaveTextContent("JAL123 INSIDE HEAVY");
    expect(screen.getByRole("status")).not.toHaveTextContent("ANA45");
  });

  it("keeps the banner hidden when fetch throws", async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error("network"));

    view = render(<WeatherAlertBanner />);
    await flushFetch();

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows overflow count beyond five rows and omits +0 more at the cap", async () => {
    const seven = Array.from({ length: 7 }, (_, i) =>
      locationRow(`AC${i}`, { intensity: "MODERATE", trigger: "INSIDE" })
    );
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(seven),
    });

    view = render(<WeatherAlertBanner />);
    await flushFetch();

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("+2 more");
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("AC0 INSIDE MODERATE");
    expect(status).toHaveTextContent("AC4 INSIDE MODERATE");
    expect(status).not.toHaveTextContent("AC5 INSIDE MODERATE");
    expect(status).not.toHaveTextContent("+0 more");

    const five = seven.slice(0, 5);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(five),
    });
    await act(async () => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByRole("status")).not.toHaveTextContent("more");
    });
  });

  it("clears the banner poll interval id on unmount", async () => {
    const setIntervalSpy = jest.spyOn(global, "setInterval");
    const clearIntervalSpy = jest.spyOn(global, "clearInterval");
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    view = render(<WeatherAlertBanner />);
    await flushFetch();

    const bannerIntervalIndex = setIntervalSpy.mock.calls.findIndex(
      (call) => call[1] === GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    expect(bannerIntervalIndex).toBeGreaterThanOrEqual(0);
    const intervalResult = setIntervalSpy.mock.results[bannerIntervalIndex];
    expect(intervalResult?.type).toBe("return");
    const bannerIntervalId: unknown =
      intervalResult?.type === "return" ? intervalResult.value : undefined;

    view?.unmount();
    view = null;

    expect(clearIntervalSpy).toHaveBeenCalledWith(bannerIntervalId);
  });

  it("does not update banner state when a fetch resolves after unmount", async () => {
    let resolveFetch:
      | ((value: { ok: boolean; json: () => Promise<unknown> }) => void)
      | undefined;
    (global.fetch as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    view = render(<WeatherAlertBanner />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(resolveFetch).toBeDefined();
    const updatesBeforeUnmount = bannerSetStateCalls.length;

    view?.unmount();
    view = null;

    await act(async () => {
      resolveFetch?.({
        ok: true,
        json: () =>
          Promise.resolve([
            locationRow("JAL123", { intensity: "HEAVY", trigger: "INSIDE" }),
          ]),
      });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(bannerSetStateCalls.length).toBe(updatesBeforeUnmount);
    expect(screen.queryByRole("status")).toBeNull();
  });
});

