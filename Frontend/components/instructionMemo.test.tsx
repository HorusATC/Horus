"use client";

import React, { useEffect } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("accepts a 100 ft multiple altitude and records it", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });
    (postAtcClearance as jest.Mock).mockResolvedValue(true);
    (postAtcClearance as jest.Mock).mockClear();

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveValue(10000);
    });

    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3000" },
    });
    expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
    expect(screen.getByLabelText("Altitude")).toHaveAttribute("step", "100");
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(postAtcClearance).toHaveBeenCalledWith(
        "JAL123",
        expect.objectContaining({ instructedAltitude: 3000 })
      );
    });
  });

  it("rejects an off-step altitude such as 11653.5 without posting", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });
    (postAtcClearance as jest.Mock).mockClear();

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveValue(10000);
    });

    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "11653.5" },
    });
    expect(screen.getByLabelText("Altitude")).toHaveValue(11653.5);
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Altitude must be a multiple of 100 ft/i)
      ).toBeInTheDocument();
    });
    expect(postAtcClearance).not.toHaveBeenCalled();
    expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Altitude")).toHaveValue(11653.5);
  });

  it("keeps an untouched fractional Current state without recording", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 11653.5 })]),
    });
    (postAtcClearance as jest.Mock).mockClear();

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/11654ft/)).toBeInTheDocument();
    });
    expect(postAtcClearance).not.toHaveBeenCalled();
    expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
  });

  it("rejects a negative altitude without posting", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });
    (postAtcClearance as jest.Mock).mockClear();

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveValue(10000);
    });
    const alt = screen.getByLabelText("Altitude");
    expect(alt).toHaveAttribute("min", "0");
    fireEvent.change(alt, { target: { value: "-100" } });
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Altitude must be a multiple of 100 ft/i)
      ).toBeInTheDocument();
    });
    expect(postAtcClearance).not.toHaveBeenCalled();
  });

  it("clears a stale RECORD error when the altitude field is edited", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });

    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveValue(10000);
    });
    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3050" },
    });
    await user.click(screen.getByRole("button", { name: /RECORD/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Altitude must be a multiple of 100 ft/i)
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3100" },
    });
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("clears a stale RECORD error when another aircraft is selected", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            locationDto({ altitude: 10000 }),
            {
              ...locationDto({ altitude: 12000 }),
              callsign: "ANA456",
            },
          ]),
      })
    );

    function SwitchableMemo() {
      const [cs, setCs] = React.useState<string | null>("JAL123");
      return (
        <SelectedAircraftProvider>
          <SetCallsignEffect callsign={cs} />
          <InstructionMemo />
          <button type="button" onClick={() => setCs("ANA456")}>
            switch-aircraft
          </button>
        </SelectedAircraftProvider>
      );
    }

    render(<SwitchableMemo />);

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveValue(10000);
    });
    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3050" },
    });
    await user.click(screen.getByRole("button", { name: /RECORD/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Altitude must be a multiple of 100 ft/i)
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /switch-aircraft/i }));

    await waitFor(() => {
      expect(
        screen.queryByText(/Altitude must be a multiple of 100 ft/i)
      ).not.toBeInTheDocument();
    });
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
