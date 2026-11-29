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

const predictedOnlyAlert: ConflictAlertDto = {
  callsignA: "ANA601",
  callsignB: "SKY605",
  riskLevel: 72,
  alertLevel: "RED_CONFLICT",
  timeToClosest: 30,
  closestHorizontalDistance: 2.5,
  closestVerticalDistance: 400,
  conflictPredicted: true,
  currentSeparationViolation: false,
  currentHorizontalDistance: 5.0,
  currentVerticalDistance: 1200,
  requiredHorizontalSeparationNm: 3.0,
  horizontalMinimumKind: "TERMINAL",
};

describe("SeparationViolationAlerts predicted-only CPA label", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (conflictApi.fetchConflictAll as jest.Mock).mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("banner shows CPA H and V together for predicted-only lines (M1)", async () => {
    (conflictApi.fetchConflictAll as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValue([predictedOnlyAlert]);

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
    expect(text).toContain("CPA H 2.5 NM V 400 ft");
    expect(text).not.toMatch(/CPA H 2\.5 NM \/ req .* · V 400/);
  });
});
