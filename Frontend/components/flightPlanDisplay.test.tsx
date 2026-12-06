"use client";

import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import FlightPlanDisplay from "./flightPlanDisplay";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as flightPlanApi from "@/utility/api/flightPlan";

jest.mock("@/utility/api/flightPlan");

function StateSetter({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

describe("FlightPlanDisplay", () => {
  it.each([
    [
      "has plan",
      {
        callsign: "JAL123",
        navigationMode: "DIRECT",
        remainingWaypoints: ["ABENO", "OMOTE"],
        hasFlightPlan: true,
        departureAirport: "RJTT",
        arrivalAirport: "RJAA",
        currentWaypoint: "ABENO",
      },
      () => {
        expect(screen.getByText(/FLIGHT PLAN — DIRECT/i)).toBeInTheDocument();
        expect(screen.getByText(/RJTT → RJAA/)).toBeInTheDocument();
        expect(screen.getByText("Current:")).toBeInTheDocument();
        expect(screen.getAllByText("ABENO").length).toBeGreaterThan(0);
        expect(screen.getByText(/OMOTE/)).toBeInTheDocument();
      },
    ],
    [
      "no active plan",
      {
        callsign: "JAL123",
        navigationMode: "DIRECT",
        remainingWaypoints: [],
        hasFlightPlan: false,
      },
      () => {
        expect(screen.getByText(/No active flight plan/i)).toBeInTheDocument();
      },
    ],
  ] as const)("displays correctly when %s", async (_, mockStatus, assert) => {
    (flightPlanApi.fetchFlightPlan as jest.Mock).mockResolvedValue(mockStatus);

    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL123" />
        <FlightPlanDisplay />
      </SelectedAircraftProvider>
    );

    await waitFor(assert);
  });

  it("keeps the waypoint list in a height-capped internal scroll (max-h-14)", async () => {
    (flightPlanApi.fetchFlightPlan as jest.Mock).mockResolvedValue({
      callsign: "JAL505",
      navigationMode: "NAV",
      remainingWaypoints: [
        "AKE",
        "STORM",
        "GODIN",
        "ABENO",
        "OMOTE",
        "XRAY",
        "YANKEE",
        "ZULU",
        "FINAL",
      ],
      hasFlightPlan: true,
      departureAirport: "RJCC",
      arrivalAirport: "RJTT",
      currentWaypoint: "STORM",
    });

    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL505" />
        <FlightPlanDisplay />
      </SelectedAircraftProvider>
    );

    const list = await screen.findByTestId("flight-plan-waypoint-list");
    expect(screen.getByText("Current:")).toBeInTheDocument();
    expect(screen.getAllByText("STORM").length).toBeGreaterThan(0);
    expect(list.className).toMatch(/\boverflow-y-auto\b/);
    expect(list.className).toMatch(/\bmax-h-14\b/);
    expect(list.className).not.toMatch(/\bmax-h-16\b/);
    expect(list.className).not.toMatch(/\bmax-h-20\b/);
    expect(list.className).not.toMatch(/\bmax-h-24\b/);
    expect(list.className).not.toMatch(/\bmax-h-40\b/);
    expect(list.className).not.toMatch(/\bmax-h-48\b/);
    expect(list.className).not.toMatch(/\bmax-h-none\b/);
    expect(screen.getByText(/FINAL/)).toBeInTheDocument();
  });

  it("shows constraint altitude as whole feet", async () => {
    (flightPlanApi.fetchFlightPlan as jest.Mock).mockResolvedValue({
      callsign: "JAL123",
      navigationMode: "NAV",
      remainingWaypoints: ["GODIN"],
      hasFlightPlan: true,
      departureAirport: "RJTT",
      arrivalAirport: "RJAA",
      currentWaypoint: "GODIN",
      route: [
        {
          fix: "GODIN",
          constraint: "AT",
          altitude: 14999.6,
        },
      ],
    });

    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL123" />
        <FlightPlanDisplay />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/GODIN AT 15000/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/14999\.6/)).not.toBeInTheDocument();
  });
});
