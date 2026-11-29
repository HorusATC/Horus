import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import SeparationViolationAlerts from "./separationViolationAlerts";
import * as conflictApi from "@/utility/api/conflict";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { ConflictAlertDto } from "@/utility/api/conflict";

jest.mock("@/utility/api/conflict", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/conflict")>(
    "@/utility/api/conflict"
  );
  return {
    ...actual,
    fetchConflictAll: jest.fn(),
  };
});

const currentOnlyAlert: ConflictAlertDto = {
  callsignA: "ANA404",
  callsignB: "SKY303",
  riskLevel: 30,
  alertLevel: "WHITE_CONFLICT",
  timeToClosest: -57,
  closestHorizontalDistance: 2.7,
  closestVerticalDistance: 2330,
  conflictPredicted: false,
  currentSeparationViolation: true,
  currentHorizontalDistance: 3.1,
  currentVerticalDistance: 680,
  requiredHorizontalSeparationNm: 5.0,
  horizontalMinimumKind: "ENROUTE",
};

describe("SeparationViolationAlerts", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (conflictApi.fetchConflictAll as jest.Mock).mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("raises banner for current-only alert (predicted false)", async () => {
    (conflictApi.fetchConflictAll as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValue([currentOnlyAlert]);

    render(<SeparationViolationAlerts />);

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    const text = screen.getByRole("alert").textContent ?? "";
    expect(text).toContain("ANA404-SKY303");
    expect(text).toMatch(/STCA violation/i);
  });

  it("banner text uses current now distances, not CPA as primary", async () => {
    (conflictApi.fetchConflictAll as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValue([currentOnlyAlert]);

    render(<SeparationViolationAlerts />);

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    const text = screen.getByRole("alert").textContent ?? "";
    expect(text).toContain("now H 3.1 NM V 680 ft");
    expect(text).toContain("CPA H 2.7 NM V 2330 ft");
    expect(text).not.toMatch(/CURRENT · H 2\.7/);
  });

  it("CURRENT banner now-line comes from current fields when they differ from CPA", async () => {
    const distinct: ConflictAlertDto = {
      ...currentOnlyAlert,
      closestHorizontalDistance: 1.2,
      closestVerticalDistance: 4500,
      currentHorizontalDistance: 4.4,
      currentVerticalDistance: 220,
    };
    (conflictApi.fetchConflictAll as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValue([distinct]);

    render(<SeparationViolationAlerts />);

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    const text = screen.getByRole("alert").textContent ?? "";
    expect(text).toContain("now H 4.4 NM V 220 ft");
    expect(text).toContain("CPA H 1.2 NM V 4500 ft");
    expect(text).not.toContain("now H 1.2");
    expect(text).not.toContain("now H 4.4 NM V 4500");
  });
});
