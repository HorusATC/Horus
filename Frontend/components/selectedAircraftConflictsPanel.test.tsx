"use client";

import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import SelectedAircraftConflictsPanel from "./selectedAircraftConflictsPanel";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as conflictApi from "@/utility/api/conflict";
import type { ConflictAlertDto } from "@/utility/api/conflict";

jest.mock("@/utility/api/conflict", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/conflict")>(
    "@/utility/api/conflict"
  );
  return {
    ...actual,
    fetchAircraftConflicts: jest.fn(),
  };
});

function SetCallsignEffect({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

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

describe("SelectedAircraftConflictsPanel", () => {
  beforeEach(() => {
    (conflictApi.fetchAircraftConflicts as jest.Mock).mockReset();
  });

  it("shows CPA H and V under the same CPA label for predicted-only pairs (M1)", async () => {
    (conflictApi.fetchAircraftConflicts as jest.Mock).mockResolvedValue([
      predictedOnlyAlert,
    ]);

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="ANA601" />
        <SelectedAircraftConflictsPanel />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/CPA H 2\.5 NM V 400 ft/)).toBeInTheDocument();
    });
    const line = screen.getByText(/CPA H 2\.5 NM V 400 ft/).textContent ?? "";
    expect(line).not.toMatch(/CPA H 2\.5 NM \/ req .* · V 400/);
  });
});
