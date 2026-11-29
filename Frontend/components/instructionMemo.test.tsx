"use client";

import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InstructionMemo from "./instructionMemo";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import type { AircraftLocationDto } from "@/utility/api/location";

import { postAtcClearance } from "@/utility/api/atcClearance";

jest.mock("@/utility/api/atcClearance", () => ({
  postAtcClearance: jest.fn().mockResolvedValue(true),
}));

function SetCallsignEffect({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function locationDto(overrides: {
  altitude: number;
  groundSpeed?: number;
  heading?: number;
}): AircraftLocationDto {
  return {
    callsign: "JAL123",
    position: {
      latitude: 35.5,
      longitude: 139.7,
      altitude: overrides.altitude,
    },
    vector: {
      heading: overrides.heading ?? 90.4,
      groundSpeed: overrides.groundSpeed ?? 450.6,
      verticalSpeed: 0,
    },
    instructedVector: {
      heading: 90,
      groundSpeed: 450,
      altitude: 31000,
    },
    type: "B738",
    model: "B738",
    originIata: "HND",
    originIcao: "RJTT",
    destinationIata: "NRT",
    destinationIcao: "RJAA",
    eta: "2026-11-29T12:00:00Z",
    navigationMode: "HEADING",
    riskLevel: 0,
  };
}

describe("InstructionMemo", () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows Current state altitude as whole feet, not float noise (M2)", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([locationDto({ altitude: 11653.999999999904 })]),
    });

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/11654ft/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/11653\.999999999904/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Altitude")).toHaveValue(11654);
  });

  it("rounds .5 and negative altitudes with Math.round (M3)", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: -1.5 })]),
    });

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/-1ft/)).toBeInTheDocument();
    });
    expect(screen.getByLabelText("Altitude")).toHaveValue(-1);
  });

  it("Recorded memo shows whole feet after typing a fractional altitude", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });
    (postAtcClearance as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toBeInTheDocument();
    });

    await user.clear(screen.getByLabelText("Altitude"));
    await user.type(screen.getByLabelText("Altitude"), "11653.5");
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(screen.getByText(/Recorded memo:/i)).toBeInTheDocument();
    });
    const recorded = screen.getByText(/Recorded memo:/i).parentElement;
    expect(recorded?.textContent).toMatch(/11654ft/);
    expect(recorded?.textContent).not.toMatch(/11653\.5/);
  });

  it("Refresh inputs from current copies whole-foot altitude", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([
          locationDto({
            altitude: 10000.6,
            groundSpeed: 250.4,
            heading: 179.5,
          }),
        ]),
    });

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/10001ft/)).toBeInTheDocument();
    });

    await user.clear(screen.getByLabelText("Altitude"));
    await user.type(screen.getByLabelText("Altitude"), "5000");
    expect(screen.getByLabelText("Altitude")).toHaveValue(5000);

    await user.click(
      screen.getByRole("button", { name: /Refresh inputs from current/i })
    );
    expect(screen.getByLabelText("Altitude")).toHaveValue(10001);
    expect(screen.getByLabelText("Speed")).toHaveValue(250);
    expect(screen.getByLabelText("Heading")).toHaveValue(180);
  });
});
