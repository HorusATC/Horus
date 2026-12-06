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

function makePair(
  other: string,
  overrides: Partial<ConflictAlertDto> = {}
): ConflictAlertDto {
  return {
    ...predictedOnlyAlert,
    callsignA: "ANA601",
    callsignB: other,
    ...overrides,
  };
}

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

  it("keeps the pair count outside the scrolling list and caps list height", async () => {
    (conflictApi.fetchAircraftConflicts as jest.Mock).mockResolvedValue([
      makePair("SKY605"),
      makePair("JAL202", { riskLevel: 40, alertLevel: "WHITE_CONFLICT" }),
      makePair("ANA404", { riskLevel: 55, alertLevel: "WHITE_CONFLICT" }),
    ]);

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="ANA601" />
        <SelectedAircraftConflictsPanel />
      </SelectedAircraftProvider>
    );

    const panel = await screen.findByTestId("selected-aircraft-conflicts");
    const heading = screen.getByTestId("selected-aircraft-conflicts-heading");
    const list = screen.getByTestId("selected-aircraft-conflicts-list");

    expect(heading.textContent ?? "").toMatch(/STCA pairs \(selected\) · 3/);
    expect(panel.contains(heading)).toBe(true);
    expect(panel.contains(list)).toBe(true);
    // Count must stay visible while the list scrolls (same pattern as Current:).
    expect(list.contains(heading)).toBe(false);
    expect(heading.contains(list)).toBe(false);

    const position = heading.compareDocumentPosition(list);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(list.className).toMatch(/\bmax-h-14\b/);
    expect(list.className).toMatch(/\boverflow-y-auto\b/);
    expect(list.className).not.toMatch(/\bmax-h-12\b/);
    expect(list.className).not.toMatch(/\bmax-h-40\b/);
    expect(list.className).not.toMatch(/\bmax-h-none\b/);
    // Outer card is not the scroller — only the list is.
    expect(panel.className).not.toMatch(/\boverflow-y-auto\b/);

    expect(screen.getByText("SKY605")).toBeInTheDocument();
    expect(screen.getByText("JAL202")).toBeInTheDocument();
    expect(screen.getByText("ANA404")).toBeInTheDocument();
  });
});
