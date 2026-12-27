"use client";

import React, { useEffect } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InstructionMemo from "./instructionMemo";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import type { AircraftLocationDto } from "@/utility/api/location";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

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
  callsign?: string;
  atcClearance?: AircraftLocationDto["atcClearance"];
}): AircraftLocationDto {
  return {
    callsign: overrides.callsign ?? "JAL123",
    position: {
      latitude: 35.5,
      longitude: 139.7,
      altitude: overrides.altitude,
    },
    vector: {
      heading: overrides.heading ?? 90.4,
      groundSpeed: overrides.groundSpeed ?? 450.6,
      verticalSpeed: 0,
      track: overrides.heading ?? 90.4,
    },
    instructedVector: {
      heading: 90,
      groundSpeed: 450,
      altitude: 31000,
    },
    atcClearance: overrides.atcClearance,
    type: "B738",
    model: "B738",
    originIata: "HND",
    originIcao: "RJTT",
    destinationIata: "NRT",
    destinationIcao: "RJAA",
    eta: "2026-11-29T12:00:00Z",
    squawk: null,
    emergency: "NONE",
    navigationMode: "HEADING",
    goAround: false,
    initialClimb: false,
    towerHandoff: false,
    sectorHandoff: false,
    riskLevel: 0,
  };
}

describe("InstructionMemo", () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  it("keeps the always-visible memo help to a short details summary", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 11000 })]),
    });
    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "RECORD" })).toBeInTheDocument();
    const help = screen.getByTestId("instruction-memo-help");
    expect(help.tagName).toBe("DETAILS");
    expect(help).not.toHaveAttribute("open");
    expect((help as HTMLDetailsElement).open).toBe(false);
    const summary = help.querySelector("summary");
    expect(summary).toBeTruthy();
    expect(summary!.textContent ?? "").toMatch(/RECORD saves ATC clearance/i);
    expect((summary!.textContent ?? "").length).toBeLessThan(80);
    const body = help.querySelector("p");
    expect(body).toBeTruthy();
    expect(body!.textContent ?? "").toMatch(/Leave a field at 0/);
    // Closed <details> must keep the long body out of the visible tree by default.
    expect(body).not.toBeVisible();
    // Long body must not be a top-level always-open paragraph outside <details>.
    const openParagraph = screen.queryByText(
      /RECORD saves the values as server-side ATC clearance/i
    );
    expect(openParagraph).not.toBeInTheDocument();
  });

  it("shows RECORDING… on the button while the clearance POST is in flight", async () => {
    const user = userEvent.setup();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([locationDto({ altitude: 10000 })]),
    });
    let resolvePost: ((ok: boolean) => void) | null = null;
    (postAtcClearance as jest.Mock).mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolvePost = resolve;
        })
    );
    render(
      <SelectedAircraftProvider>
        <SetCallsignEffect callsign="JAL123" />
        <InstructionMemo />
      </SelectedAircraftProvider>
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
    });
    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "11000" },
    });
    await user.click(screen.getByRole("button", { name: "RECORD" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "RECORDING…" })
      ).toBeInTheDocument();
    });
    expect(resolvePost).not.toBeNull();
    await act(async () => {
      resolvePost!(true);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "RECORD" })
      ).toBeInTheDocument();
    });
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
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("11654");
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
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("-1");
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
    });

    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3000" },
    });
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(postAtcClearance).toHaveBeenCalledWith(
        "JAL123",
        expect.objectContaining({ instructedAltitude: 3000 })
      );
    });
  });

  it("rejects a fractional altitude such as 11653.5 as non-integer without posting", async () => {
    // Spec 20261129-instruction-input-integers: format check before lattice;
    // decimals get "Enter a whole number", not the 100 ft message.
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
    });

    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "11653.5" },
    });
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("11653.5");
    await user.click(screen.getByRole("button", { name: /RECORD/i }));

    await waitFor(() => {
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
    });
    expect(postAtcClearance).not.toHaveBeenCalled();
    expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("11653.5");
  });

  it("T6: rejects integer off-step altitude 3050 with the 100 ft message", async () => {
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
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
    expect(postAtcClearance).not.toHaveBeenCalled();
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
    });
    const alt = screen.getByLabelText("Altitude");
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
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
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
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
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("5000");

    await user.click(
      screen.getByRole("button", { name: /Refresh inputs from current/i })
    );
    expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10001");
    expect(screen.getByLabelText("Speed")).toHaveDisplayValue("250");
    expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
  });

  describe("instruction integer input (T1–T8)", () => {
    const invalidStrings = ["0x10", "abc", "1e", ""] as const;

    async function renderMemoReady() {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            locationDto({
              altitude: 10000,
              groundSpeed: 200,
              heading: 180,
            }),
          ]),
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
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
      });
    }

    async function expectMemoRejectsFieldValue(
      label: "Altitude" | "Speed" | "Heading",
      raw: string
    ) {
      const user = userEvent.setup();
      await renderMemoReady();
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "90" },
      });
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: raw },
      });

      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expectNothingCommitted(postAtcClearance as jest.Mock);
      expect(screen.getByLabelText(label)).toHaveDisplayValue(raw);
    }

    it("T1: paste 1e3 into altitude then RECORD posts nothing and keeps draft", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      expect("1e3").not.toBe("1000");
      expect(Number("1e3")).toBe(1000);

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
      await user.click(screen.getByRole("button", { name: /RECORD/i }));

      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expectNothingCommitted(postAtcClearance as jest.Mock);
      expect(postAtcClearance).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ instructedAltitude: 1000 })
      );
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
    });

    it("T2: speed 250.5 and heading 90.4 RECORD posts nothing", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      expect(250.5).not.toBe(251);
      expect(90.4).not.toBe(90);

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250.5" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "90.4" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));

      await waitFor(() => {
        expect(
          screen.getAllByText(/Enter a whole number/i).length
        ).toBeGreaterThan(0);
      });
      expectNothingCommitted(postAtcClearance as jest.Mock);
      expect(postAtcClearance).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ instructedGroundSpeed: 251 })
      );
      expect(postAtcClearance).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ instructedHeading: 90 })
      );
    });

    it.each(invalidStrings)(
      "rejects %j in memo altitude without POST",
      async (raw) => {
        await expectMemoRejectsFieldValue("Altitude", raw);
      }
    );

    it.each(invalidStrings)(
      "rejects %j in memo speed without POST",
      async (raw) => {
        await expectMemoRejectsFieldValue("Speed", raw);
      }
    );

    it.each(invalidStrings)(
      "rejects %j in memo heading without POST",
      async (raw) => {
        await expectMemoRejectsFieldValue("Heading", raw);
      }
    );

    it("T4: heading 361 RECORD posts nothing and does not clamp to 360", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      expect(361).not.toBe(360);

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "361" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));

      await waitFor(() => {
        expect(screen.getByText(/Heading must be 0–360/i)).toBeInTheDocument();
      });
      expectNothingCommitted(postAtcClearance as jest.Mock);
      expect(postAtcClearance).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ instructedHeading: 360 })
      );
    });

    it("T5: legal integers 3000 / 250 / 090 and 360 are recorded", async () => {
      const user = userEvent.setup();
      await renderMemoReady();

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "090" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));

      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith("JAL123", {
          instructedAltitude: 3000,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
        });
      });

      (postAtcClearance as jest.Mock).mockClear();
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "360" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith(
          "JAL123",
          expect.objectContaining({ instructedHeading: 360 })
        );
      });
    });

    it("T7: field error clears on edit; other-field edit keeps rejected draft", async () => {
      const user = userEvent.setup();
      await renderMemoReady();

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "260" },
      });
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      expect(
        screen.queryByText(/Enter a whole number/i)
      ).not.toBeInTheDocument();
    });

    it("T7: success clears field errors", async () => {
      const user = userEvent.setup();
      await renderMemoReady();

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "90" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalled();
      });
      expect(
        screen.queryByText(/Enter a whole number/i)
      ).not.toBeInTheDocument();
    });

    it("T-M1: rejected draft survives deferred location fetch resolve", async () => {
      const user = userEvent.setup();
      const locationPayload = [
        locationDto({
          altitude: 10000,
          groundSpeed: 200,
          heading: 180,
        }),
      ];
      let resolveLocation: (() => void) | null = null;
      let locationReady = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (locationReady) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(locationPayload),
          });
        }
        return new Promise((resolve) => {
          resolveLocation = () => {
            locationReady = true;
            resolve({
              ok: true,
              json: () => Promise.resolve(locationPayload),
            });
          };
        });
      });
      (postAtcClearance as jest.Mock).mockClear();

      expect(10000).not.toBe(3000);
      expect("1e3").not.toBe("10000");

      render(
        <SelectedAircraftProvider>
          <SetCallsignEffect callsign="JAL123" />
          <InstructionMemo />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("");
      });
      expect(screen.getByLabelText("Speed")).toHaveDisplayValue("");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("");
      expect(screen.queryByText(/Current state/i)).not.toBeInTheDocument();

      await user.clear(screen.getByLabelText("Altitude"));
      await user.type(screen.getByLabelText("Altitude"), "1e3");
      await user.clear(screen.getByLabelText("Speed"));
      await user.type(screen.getByLabelText("Speed"), "250");
      await user.clear(screen.getByLabelText("Heading"));
      await user.type(screen.getByLabelText("Heading"), "90");
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expect(postAtcClearance).not.toHaveBeenCalled();

      expect(resolveLocation).not.toBeNull();
      resolveLocation!();

      await waitFor(() => {
        expect(screen.getByText("10000ft / 200kts / 180°")).toBeInTheDocument();
      });
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
      expect(screen.getByLabelText("Speed")).toHaveDisplayValue("250");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("90");
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      expect(postAtcClearance).not.toHaveBeenCalled();
    });

    it("T-M2: clearing last field error before deferred fetch lets drafts follow location", async () => {
      const user = userEvent.setup();
      const locationPayload = [
        locationDto({
          altitude: 10000,
          groundSpeed: 200,
          heading: 180,
        }),
      ];
      let resolveLocation: (() => void) | null = null;
      let locationReady = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (locationReady) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(locationPayload),
          });
        }
        return new Promise((resolve) => {
          resolveLocation = () => {
            locationReady = true;
            resolve({
              ok: true,
              json: () => Promise.resolve(locationPayload),
            });
          };
        });
      });
      (postAtcClearance as jest.Mock).mockClear();

      expect(3000).not.toBe(10000);
      expect(250).not.toBe(200);
      expect(90).not.toBe(180);

      render(
        <SelectedAircraftProvider>
          <SetCallsignEffect callsign="JAL123" />
          <InstructionMemo />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("");
      });

      await user.type(screen.getByLabelText("Altitude"), "1e3");
      await user.type(screen.getByLabelText("Speed"), "250");
      await user.type(screen.getByLabelText("Heading"), "90");
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expect(postAtcClearance).not.toHaveBeenCalled();

      await user.clear(screen.getByLabelText("Altitude"));
      await user.type(screen.getByLabelText("Altitude"), "3000");
      expect(
        screen.queryByText(/Enter a whole number/i)
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      expect(screen.getByLabelText("Speed")).toHaveDisplayValue("250");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("90");

      expect(resolveLocation).not.toBeNull();
      resolveLocation!();

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
      });
      expect(screen.getByLabelText("Speed")).toHaveDisplayValue("200");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
      expect(screen.getByText("10000ft / 200kts / 180°")).toBeInTheDocument();
    });

    it("T-M3: Refresh after rejected RECORD clears protection so late first fetch follows", async () => {
      jest.useFakeTimers();
      try {
        const user = userEvent.setup({
          advanceTimers: jest.advanceTimersByTime,
        });

        const firstFetchPayload = [
          locationDto({
            altitude: 10000,
            groundSpeed: 200,
            heading: 180,
          }),
        ];
        const intervalPayload = [
          locationDto({
            altitude: 12000,
            groundSpeed: 220,
            heading: 45,
          }),
        ];
        expect(10000).not.toBe(12000);
        expect(200).not.toBe(220);
        expect(180).not.toBe(45);

        let resolveFirstFetch: (() => void) | null = null;
        let fetchCall = 0;
        (global.fetch as jest.Mock).mockImplementation(() => {
          fetchCall += 1;
          if (fetchCall === 1) {
            return new Promise((resolve) => {
              resolveFirstFetch = () => {
                resolve({
                  ok: true,
                  json: () => Promise.resolve(firstFetchPayload),
                });
              };
            });
          }
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(intervalPayload),
          });
        });
        (postAtcClearance as jest.Mock).mockClear();

        render(
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign="JAL123" />
            <InstructionMemo />
          </SelectedAircraftProvider>
        );

        await waitFor(() => {
          expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("");
        });
        expect(screen.queryByText(/Current state/i)).not.toBeInTheDocument();

        act(() => {
          jest.advanceTimersByTime(3000);
        });
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });

        await waitFor(() => {
          expect(
            screen.getByText("12000ft / 220kts / 45°")
          ).toBeInTheDocument();
        });

        await user.type(screen.getByLabelText("Altitude"), "1e3");
        await user.type(screen.getByLabelText("Speed"), "250");
        await user.type(screen.getByLabelText("Heading"), "90");
        await user.click(screen.getByRole("button", { name: /RECORD/i }));
        await waitFor(() => {
          expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
        });
        expect(postAtcClearance).not.toHaveBeenCalled();

        await user.click(
          screen.getByRole("button", { name: /Refresh inputs from current/i })
        );
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("12000");
        expect(screen.getByLabelText("Speed")).toHaveDisplayValue("220");
        expect(screen.getByLabelText("Heading")).toHaveDisplayValue("45");
        expect(
          screen.queryByText(/Enter a whole number/i)
        ).not.toBeInTheDocument();

        expect(resolveFirstFetch).not.toBeNull();
        await act(async () => {
          resolveFirstFetch!();
          await Promise.resolve();
          await Promise.resolve();
        });

        await waitFor(() => {
          expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
        });
        expect(screen.getByLabelText("Speed")).toHaveDisplayValue("200");
        expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
        expect(screen.getByText("10000ft / 200kts / 180°")).toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });

    it("T-M4: aircraft switch clears Current state so Refresh cannot copy the previous aircraft", async () => {
      const user = userEvent.setup();
      const jalPayload = locationDto({
        altitude: 15000,
        groundSpeed: 270,
        heading: 191,
      });
      const anaPayload = {
        ...locationDto({
          altitude: 20000,
          groundSpeed: 220,
          heading: 45,
        }),
        callsign: "ANA456",
      };
      expect(jalPayload.position.altitude).not.toBe(
        anaPayload.position.altitude
      );
      expect(jalPayload.vector.groundSpeed).not.toBe(
        anaPayload.vector.groundSpeed
      );
      expect(jalPayload.vector.heading).not.toBe(anaPayload.vector.heading);

      let resolveAnaFetch: (() => void) | null = null;
      let anaFetchStarted = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (!anaFetchStarted) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([jalPayload, anaPayload]),
          });
        }
        return new Promise((resolve) => {
          resolveAnaFetch = () => {
            resolve({
              ok: true,
              json: () => Promise.resolve([jalPayload, anaPayload]),
            });
          };
        });
      });
      (postAtcClearance as jest.Mock).mockClear();

      function SwitchableMemo() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button
              type="button"
              onClick={() => {
                anaFetchStarted = true;
                setCs("ANA456");
              }}
            >
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<SwitchableMemo />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("15000");
      });
      expect(screen.getByText("15000ft / 270kts / 191°")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Refresh inputs from current/i })
      ).toBeInTheDocument();

      await user.clear(screen.getByLabelText("Altitude"));
      await user.type(screen.getByLabelText("Altitude"), "1e3");
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );

      await waitFor(() => {
        expect(screen.queryByText(/Current state/i)).not.toBeInTheDocument();
      });
      expect(
        screen.queryByRole("button", { name: /Refresh inputs from current/i })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("15000ft / 270kts / 191°")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Enter a whole number/i)
      ).not.toBeInTheDocument();

      expect(resolveAnaFetch).not.toBeNull();
      resolveAnaFetch!();

      await waitFor(() => {
        expect(screen.getByText("20000ft / 220kts / 45°")).toBeInTheDocument();
      });
      expect(
        screen.getByRole("button", { name: /Refresh inputs from current/i })
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("20000");
      expect(screen.getByLabelText("Speed")).toHaveDisplayValue("220");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("45");
      expect(
        screen.queryByText("15000ft / 270kts / 191°")
      ).not.toBeInTheDocument();
    });

    it("T-M5: stale 3s-interval fetch for previous aircraft is ignored after switch", async () => {
      jest.useFakeTimers();
      try {
        const user = userEvent.setup({
          advanceTimers: jest.advanceTimersByTime,
        });
        const jalPayload = locationDto({
          altitude: 15000,
          groundSpeed: 270,
          heading: 191,
        });
        const anaPayload = {
          ...locationDto({
            altitude: 20000,
            groundSpeed: 220,
            heading: 45,
          }),
          callsign: "ANA456",
        };
        expect(jalPayload.position.altitude).not.toBe(
          anaPayload.position.altitude
        );
        expect(jalPayload.vector.groundSpeed).not.toBe(
          anaPayload.vector.groundSpeed
        );
        expect(jalPayload.vector.heading).not.toBe(anaPayload.vector.heading);

        let fetchCall = 0;
        let resolveStaleJalInterval: (() => void) | null = null;
        (global.fetch as jest.Mock).mockImplementation(() => {
          fetchCall += 1;
          if (fetchCall === 1) {
            // JAL123 initial callsign-effect fetch
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve([jalPayload, anaPayload]),
            });
          }
          if (fetchCall === 2) {
            // JAL123 3 s interval fetch — held across the switch
            return new Promise((resolve) => {
              resolveStaleJalInterval = () => {
                resolve({
                  ok: true,
                  json: () => Promise.resolve([jalPayload, anaPayload]),
                });
              };
            });
          }
          // ANA456 initial fetch (and any later polls)
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([jalPayload, anaPayload]),
          });
        });
        (postAtcClearance as jest.Mock).mockClear();

        const SwitchableMemo = () => {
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
        };

        render(<SwitchableMemo />);
        await waitFor(() => {
          expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("15000");
        });
        expect(screen.getByText("15000ft / 270kts / 191°")).toBeInTheDocument();

        act(() => {
          jest.advanceTimersByTime(3000);
        });
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });
        expect(resolveStaleJalInterval).not.toBeNull();
        expect(fetchCall).toBe(2);

        await user.click(
          screen.getByRole("button", { name: /switch-aircraft/i })
        );
        await waitFor(() => {
          expect(
            screen.getByText("20000ft / 220kts / 45°")
          ).toBeInTheDocument();
        });
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("20000");

        await act(async () => {
          resolveStaleJalInterval!();
          await Promise.resolve();
          await Promise.resolve();
        });

        expect(
          screen.queryByText("15000ft / 270kts / 191°")
        ).not.toBeInTheDocument();
        expect(screen.getByText("20000ft / 220kts / 45°")).toBeInTheDocument();
        expect(
          screen.getByRole("button", { name: /Refresh inputs from current/i })
        ).toBeInTheDocument();

        await user.click(
          screen.getByRole("button", { name: /Refresh inputs from current/i })
        );
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("20000");
        expect(screen.getByLabelText("Speed")).toHaveDisplayValue("220");
        expect(screen.getByLabelText("Heading")).toHaveDisplayValue("45");
        expect(screen.getByLabelText("Altitude")).not.toHaveDisplayValue(
          "15000"
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it("T-M5b: 3s-interval null location clears Current state", async () => {
      jest.useFakeTimers();
      try {
        let fetchCall = 0;
        (global.fetch as jest.Mock).mockImplementation(() => {
          fetchCall += 1;
          if (fetchCall === 1) {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve([
                  locationDto({
                    altitude: 10000,
                    groundSpeed: 200,
                    heading: 180,
                  }),
                ]),
            });
          }
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([]),
          });
        });

        render(
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign="JAL123" />
            <InstructionMemo />
          </SelectedAircraftProvider>
        );
        await waitFor(() => {
          expect(
            screen.getByText("10000ft / 200kts / 180°")
          ).toBeInTheDocument();
        });

        act(() => {
          jest.advanceTimersByTime(3000);
        });
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });

        await waitFor(() => {
          expect(screen.queryByText(/Current state/i)).not.toBeInTheDocument();
        });
        expect(
          screen.queryByRole("button", {
            name: /Refresh inputs from current/i,
          })
        ).not.toBeInTheDocument();
        expect(
          screen.queryByText("10000ft / 200kts / 180°")
        ).not.toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });

    it("T8: rejected draft survives same-callsign re-render; switch clears", async () => {
      const user = userEvent.setup();
      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              locationDto({
                altitude: 10000,
                groundSpeed: 200,
                heading: 180,
              }),
              {
                ...locationDto({ altitude: 12000 }),
                callsign: "ANA456",
              },
            ]),
        })
      );
      (postAtcClearance as jest.Mock).mockClear();

      function SwitchableMemo() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        const [, setTick] = React.useState(0);
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button type="button" onClick={() => setTick((t) => t + 1)}>
              same-callsign-rerender
            </button>
            <button type="button" onClick={() => setCs("ANA456")}>
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<SwitchableMemo />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /same-callsign-rerender/i })
      );
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );
      await waitFor(() => {
        expect(
          screen.queryByText(/Enter a whole number/i)
        ).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("12000");
      });
    });

    it("T8b: without rejected draft, Refresh follows new current values", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "5000" },
      });
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("5000");
      await user.click(
        screen.getByRole("button", { name: /Refresh inputs from current/i })
      );
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("10000");
    });

    it("Refresh inputs from current clears memo field errors", async () => {
      const user = userEvent.setup();
      await renderMemoReady();

      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "361" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Heading must be 0–360/i)).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /Refresh inputs from current/i })
      );
      await waitFor(() => {
        expect(
          screen.queryByText(/Heading must be 0–360/i)
        ).not.toBeInTheDocument();
      });
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
    });

    it("ArrowUp/ArrowDown step memo drafts and preserve invalid rejected drafts", async () => {
      const user = userEvent.setup();
      await renderMemoReady();

      const altitude = screen.getByLabelText("Altitude");
      const speed = screen.getByLabelText("Speed");
      const heading = screen.getByLabelText("Heading");

      fireEvent.change(altitude, { target: { value: "" } });
      fireEvent.keyDown(altitude, { key: "ArrowUp" });
      expect(altitude).toHaveDisplayValue("100");
      fireEvent.keyDown(altitude, { key: "ArrowDown" });
      expect(altitude).toHaveDisplayValue("0");
      fireEvent.keyDown(altitude, { key: "ArrowDown" });
      expect(altitude).toHaveDisplayValue("0");

      fireEvent.change(speed, { target: { value: "0" } });
      fireEvent.keyDown(speed, { key: "ArrowUp" });
      expect(speed).toHaveDisplayValue("1");
      fireEvent.keyDown(speed, { key: "ArrowDown" });
      expect(speed).toHaveDisplayValue("0");

      fireEvent.change(heading, { target: { value: "360" } });
      fireEvent.keyDown(heading, { key: "ArrowUp" });
      expect(heading).toHaveDisplayValue("360");
      fireEvent.change(heading, { target: { value: "001" } });
      fireEvent.keyDown(heading, { key: "ArrowDown" });
      expect(heading).toHaveDisplayValue("0");

      // Non-arrow keys must still type (kills always-step / key-guard mutants).
      fireEvent.change(altitude, { target: { value: "" } });
      await user.type(altitude, "5");
      expect(altitude).toHaveDisplayValue("5");

      fireEvent.change(altitude, { target: { value: "1e3" } });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      fireEvent.keyDown(altitude, { key: "ArrowUp" });
      expect(altitude).toHaveDisplayValue("1e3");
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      expectNothingCommitted(postAtcClearance as jest.Mock);
    });

    it("ArrowUp from off-step altitude snaps to lattice then RECORD sends snapped value", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      (postAtcClearance as jest.Mock).mockClear();

      // Literal expected: 3050 ↑ → 3100 (not ±100 from 3050).
      expect(3050 + 100).not.toBe(3100);
      const altitude = screen.getByLabelText("Altitude");
      fireEvent.change(altitude, { target: { value: "3050" } });
      fireEvent.keyDown(altitude, { key: "ArrowUp" });
      expect(altitude).toHaveDisplayValue("3100");

      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "90" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith("JAL123", {
          instructedAltitude: 3100,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
        });
      });
    });

    it("R5: untouched blur commits nothing", async () => {
      await renderMemoReady();
      (postAtcClearance as jest.Mock).mockClear();
      await blurUntouched(screen.getByLabelText("Altitude"));
      expectNothingCommitted(postAtcClearance as jest.Mock);
    });

    it("T-PH: empty altitude has no 0 placeholder and still rejects empty RECORD", async () => {
      const user = userEvent.setup();
      await renderMemoReady();
      (postAtcClearance as jest.Mock).mockClear();

      const altitude = screen.getByLabelText("Altitude");
      expect(altitude).not.toHaveAttribute("placeholder", "0");
      expect(screen.getByLabelText("Speed")).not.toHaveAttribute(
        "placeholder",
        "0"
      );
      expect(screen.getByLabelText("Heading")).not.toHaveAttribute(
        "placeholder",
        "0"
      );

      await user.clear(altitude);
      expect(altitude).toHaveDisplayValue("");
      await user.clear(screen.getByLabelText("Speed"));
      await user.type(screen.getByLabelText("Speed"), "250");
      await user.clear(screen.getByLabelText("Heading"));
      await user.type(screen.getByLabelText("Heading"), "90");
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expectNothingCommitted(postAtcClearance as jest.Mock);
    });
  });

  describe("Recorded memo rehydration from atcClearance (spec-75)", () => {
    const jalClearance = {
      altitude: 11000,
      groundSpeed: 280,
      heading: 270,
    };
    const anaClearance = {
      altitude: 22000,
      groundSpeed: 310,
      heading: 90,
    };

    function SwitchableMemo({
      onSwitch,
    }: {
      onSwitch?: (next: string) => void;
    }) {
      const [cs, setCs] = React.useState<string | null>("JAL123");
      return (
        <SelectedAircraftProvider>
          <SetCallsignEffect callsign={cs} />
          <InstructionMemo />
          <button
            type="button"
            onClick={() => {
              const next = "ANA456";
              onSwitch?.(next);
              setCs(next);
            }}
          >
            switch-aircraft
          </button>
        </SelectedAircraftProvider>
      );
    }

    it("T-R1: switch A→B shows B's atcClearance as Recorded memo", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      expect(jalClearance.altitude).not.toBe(anaClearance.altitude);
      expect(jalClearance.groundSpeed).not.toBe(anaClearance.groundSpeed);
      expect(jalClearance.heading).not.toBe(anaClearance.heading);

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      render(<SwitchableMemo />);
      await waitFor(() => {
        expect(screen.getByText(/Recorded memo:/i)).toBeInTheDocument();
      });
      expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );

      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Recorded memo:/i)).toBeInTheDocument();
    });

    it("T-R2: switch to aircraft with null atcClearance hides Recorded memo", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
      });
      expect(ana.atcClearance).toBeUndefined();

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      render(<SwitchableMemo />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("15000");
      });
      expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
    });

    it("T-R3: stale initial fetch for A is ignored after switching to B", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });

      let resolveJalFetch: (() => void) | null = null;
      let switched = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (!switched) {
          return new Promise((resolve) => {
            resolveJalFetch = () => {
              resolve({
                ok: true,
                json: () => Promise.resolve([jal, ana]),
              });
            };
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        });
      });

      render(
        <SwitchableMemo
          onSwitch={() => {
            switched = true;
          }}
        />
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("");
      });
      expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      expect(resolveJalFetch).not.toBeNull();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );

      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });

      await act(async () => {
        resolveJalFetch!();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
    });

    it("T-R4b: pending RECORD POST after A→B does not overwrite B's hydrated memo", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };
      expect(pendingRecord.altitude).not.toBe(anaClearance.altitude);
      expect(pendingRecord.altitude).not.toBe(jalClearance.altitude);

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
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
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith(
          "JAL123",
          expect.objectContaining({
            instructedAltitude: pendingRecord.altitude,
          })
        );
      });
      expect(resolvePost).not.toBeNull();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );
      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });

      await act(async () => {
        resolvePost!(true);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      expect(
        screen.queryByText("18000ft / 300kts / 120°")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
    });

    it("T-R4c: pending RECORD POST during B's pending fetch does not block B rehydration", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };
      expect(pendingRecord.altitude).not.toBe(anaClearance.altitude);

      let resolveAnaFetch: (() => void) | null = null;
      let anaFetchStarted = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (!anaFetchStarted) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([jal, ana]),
          });
        }
        return new Promise((resolve) => {
          resolveAnaFetch = () => {
            resolve({
              ok: true,
              json: () => Promise.resolve([jal, ana]),
            });
          };
        });
      });

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
          })
      );

      function SwitchHoldAnaFetch() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button
              type="button"
              onClick={() => {
                anaFetchStarted = true;
                setCs("ANA456");
              }}
            >
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<SwitchHoldAnaFetch />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith(
          "JAL123",
          expect.objectContaining({
            instructedAltitude: pendingRecord.altitude,
          })
        );
      });
      expect(resolvePost).not.toBeNull();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );
      await waitFor(() => {
        expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      });
      expect(resolveAnaFetch).not.toBeNull();

      await act(async () => {
        resolvePost!(true);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      expect(
        screen.queryByText("18000ft / 300kts / 120°")
      ).not.toBeInTheDocument();

      await act(async () => {
        resolveAnaFetch!();
        await Promise.resolve();
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });
      expect(
        screen.queryByText("18000ft / 300kts / 120°")
      ).not.toBeInTheDocument();
    });

    it("T-R4: RECORD after switch is kept over a late initial fetch", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      expect(anaClearance.altitude).not.toBe(18000);
      expect(anaClearance.groundSpeed).not.toBe(300);
      expect(anaClearance.heading).not.toBe(120);

      let resolveAnaFetch: (() => void) | null = null;
      let anaFetchStarted = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (!anaFetchStarted) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([jal, ana]),
          });
        }
        return new Promise((resolve) => {
          resolveAnaFetch = () => {
            resolve({
              ok: true,
              json: () => Promise.resolve([jal, ana]),
            });
          };
        });
      });
      (postAtcClearance as jest.Mock).mockResolvedValue(true);
      (postAtcClearance as jest.Mock).mockClear();

      function SwitchHoldAnaFetch() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button
              type="button"
              onClick={() => {
                anaFetchStarted = true;
                setCs("ANA456");
              }}
            >
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<SwitchHoldAnaFetch />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );
      await waitFor(() => {
        expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      });
      expect(resolveAnaFetch).not.toBeNull();

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "18000" },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: "300" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "120" },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith("ANA456", {
          instructedAltitude: 18000,
          instructedGroundSpeed: 300,
          instructedHeading: 120,
        });
      });
      expect(screen.getByText("18000ft / 300kts / 120°")).toBeInTheDocument();

      await act(async () => {
        resolveAnaFetch!();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("18000ft / 300kts / 120°")).toBeInTheDocument();
      expect(
        screen.queryByText("22000ft / 310kts / 90°")
      ).not.toBeInTheDocument();
    });

    it("T-R5: Recorded memo omits unset axes (altitude>=100, heading>0, speed>0)", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            locationDto({
              altitude: 10000,
              groundSpeed: 200,
              heading: 180,
              atcClearance: { altitude: 12000, groundSpeed: 0, heading: 0 },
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
        expect(screen.getByText(/Recorded memo:/i)).toBeInTheDocument();
      });
      const recordedHeading = screen.getByText(/Recorded memo:/i);
      const recordedBlock = recordedHeading.parentElement;
      expect(recordedBlock).not.toBeNull();
      expect(recordedBlock!.textContent).toContain("12000ft");
      expect(recordedBlock!.textContent).not.toMatch(/kts/);
      expect(recordedBlock!.textContent).not.toMatch(/°/);
      expect(recordedBlock!.textContent).not.toMatch(/\//);
    });

    it("T-R5b: Recorded memo omits unset altitude when only speed/heading recorded", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            locationDto({
              altitude: 10000,
              groundSpeed: 200,
              heading: 180,
              atcClearance: { altitude: 0, groundSpeed: 280, heading: 270 },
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
        expect(screen.getByText(/Recorded memo:/i)).toBeInTheDocument();
      });
      const recordedBlock = screen.getByText(/Recorded memo:/i).parentElement;
      expect(recordedBlock).not.toBeNull();
      expect(recordedBlock!.textContent).toBe("Recorded memo:280kts / 270°");
      expect(recordedBlock!.textContent).not.toMatch(/ft/);
    });

    it("T-R5c: all-zero atcClearance hides Recorded memo block", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            locationDto({
              altitude: 10000,
              groundSpeed: 200,
              heading: 180,
              atcClearance: { altitude: 0, groundSpeed: 0, heading: 0 },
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
        expect(screen.getByText("10000ft / 200kts / 180°")).toBeInTheDocument();
      });
      expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
    });

    it("T-R6: 3s poll does not refresh Recorded memo from atcClearance", async () => {
      jest.useFakeTimers();
      try {
        const first = locationDto({
          altitude: 10000,
          groundSpeed: 200,
          heading: 180,
          atcClearance: jalClearance,
        });
        const polled = locationDto({
          altitude: 10100,
          groundSpeed: 210,
          heading: 185,
          atcClearance: anaClearance,
        });
        expect(jalClearance.altitude).not.toBe(anaClearance.altitude);

        let fetchCall = 0;
        (global.fetch as jest.Mock).mockImplementation(() => {
          fetchCall += 1;
          const payload = fetchCall === 1 ? [first] : [polled];
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(payload),
          });
        });

        render(
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign="JAL123" />
            <InstructionMemo />
          </SelectedAircraftProvider>
        );

        await waitFor(() => {
          expect(
            screen.getByText("11000ft / 280kts / 270°")
          ).toBeInTheDocument();
        });

        act(() => {
          jest.advanceTimersByTime(3000);
        });
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });

        await waitFor(() => {
          expect(
            screen.getByText("10100ft / 210kts / 185°")
          ).toBeInTheDocument();
        });
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
        expect(
          screen.queryByText("22000ft / 310kts / 90°")
        ).not.toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });

    it("T-R7: A→B→A pending RECORD success after return shows recorded values", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };
      expect(pendingRecord.altitude).not.toBe(jalClearance.altitude);
      expect(pendingRecord.altitude).not.toBe(anaClearance.altitude);

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
          })
      );

      function RoundTripMemo() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button type="button" onClick={() => setCs("ANA456")}>
              switch-to-b
            </button>
            <button type="button" onClick={() => setCs("JAL123")}>
              switch-to-a
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<RoundTripMemo />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith(
          "JAL123",
          expect.objectContaining({
            instructedAltitude: pendingRecord.altitude,
          })
        );
      });
      expect(resolvePost).not.toBeNull();

      await user.click(screen.getByRole("button", { name: /switch-to-b/i }));
      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: /switch-to-a/i }));
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      await act(async () => {
        resolvePost!(true);
        await Promise.resolve();
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(screen.getByText("18000ft / 300kts / 120°")).toBeInTheDocument();
      });
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("22000ft / 310kts / 90°")
      ).not.toBeInTheDocument();
    });

    it("T-R7b: late return fetch after RECORD success does not overwrite recorded memo", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };
      expect(pendingRecord.altitude).not.toBe(jalClearance.altitude);

      let resolveReturnFetch: (() => void) | null = null;
      let returnFetchStarted = false;
      (global.fetch as jest.Mock).mockImplementation(() => {
        if (!returnFetchStarted) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([jal, ana]),
          });
        }
        return new Promise((resolve) => {
          resolveReturnFetch = () => {
            resolve({
              ok: true,
              json: () => Promise.resolve([jal, ana]),
            });
          };
        });
      });

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
          })
      );

      function RoundTripHoldReturnFetch() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button type="button" onClick={() => setCs("ANA456")}>
              switch-to-b
            </button>
            <button
              type="button"
              onClick={() => {
                returnFetchStarted = true;
                setCs("JAL123");
              }}
            >
              switch-to-a
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<RoundTripHoldReturnFetch />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalledWith(
          "JAL123",
          expect.objectContaining({
            instructedAltitude: pendingRecord.altitude,
          })
        );
      });
      expect(resolvePost).not.toBeNull();

      await user.click(screen.getByRole("button", { name: /switch-to-b/i }));
      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: /switch-to-a/i }));
      await waitFor(() => {
        expect(screen.queryByText(/Recorded memo:/i)).not.toBeInTheDocument();
      });
      expect(resolveReturnFetch).not.toBeNull();

      await act(async () => {
        resolvePost!(true);
        await Promise.resolve();
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(screen.getByText("18000ft / 300kts / 120°")).toBeInTheDocument();
      });

      await act(async () => {
        resolveReturnFetch!();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("18000ft / 300kts / 120°")).toBeInTheDocument();
      expect(
        screen.queryByText("11000ft / 280kts / 270°")
      ).not.toBeInTheDocument();
    });

    it("T-R7c: A→B→A pending RECORD failure shows error on A", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
          })
      );

      function RoundTripMemo() {
        const [cs, setCs] = React.useState<string | null>("JAL123");
        return (
          <SelectedAircraftProvider>
            <SetCallsignEffect callsign={cs} />
            <InstructionMemo />
            <button type="button" onClick={() => setCs("ANA456")}>
              switch-to-b
            </button>
            <button type="button" onClick={() => setCs("JAL123")}>
              switch-to-a
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<RoundTripMemo />);
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalled();
      });
      expect(resolvePost).not.toBeNull();

      await user.click(screen.getByRole("button", { name: /switch-to-b/i }));
      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });
      expect(
        screen.queryByText(/Failed to save clearance to server/i)
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /switch-to-a/i }));
      await waitFor(() => {
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      await act(async () => {
        resolvePost!(false);
        await Promise.resolve();
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(
          screen.getByText(/Failed to save clearance to server/i)
        ).toBeInTheDocument();
      });
      expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      expect(
        screen.queryByText("18000ft / 300kts / 120°")
      ).not.toBeInTheDocument();
    });

    it("T-R7d: A→B pending RECORD failure does not show error on B", async () => {
      const user = userEvent.setup();
      const jal = locationDto({
        altitude: 10000,
        groundSpeed: 250,
        heading: 180,
        atcClearance: jalClearance,
      });
      const ana = locationDto({
        altitude: 15000,
        groundSpeed: 260,
        heading: 45,
        callsign: "ANA456",
        atcClearance: anaClearance,
      });
      const pendingRecord = {
        altitude: 18000,
        groundSpeed: 300,
        heading: 120,
      };

      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve([jal, ana]),
        })
      );

      let resolvePost: ((ok: boolean) => void) | null = null;
      (postAtcClearance as jest.Mock).mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePost = resolve;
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
        expect(screen.getByText("11000ft / 280kts / 270°")).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: String(pendingRecord.altitude) },
      });
      fireEvent.change(screen.getByLabelText("Speed"), {
        target: { value: String(pendingRecord.groundSpeed) },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: String(pendingRecord.heading) },
      });
      await user.click(screen.getByRole("button", { name: /RECORD/i }));
      await waitFor(() => {
        expect(postAtcClearance).toHaveBeenCalled();
      });
      expect(resolvePost).not.toBeNull();

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );
      await waitFor(() => {
        expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      });

      await act(async () => {
        resolvePost!(false);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(
        screen.queryByText(/Failed to save clearance to server/i)
      ).not.toBeInTheDocument();
      expect(screen.getByText("22000ft / 310kts / 90°")).toBeInTheDocument();
      expect(
        screen.queryByText("18000ft / 300kts / 120°")
      ).not.toBeInTheDocument();
    });
  });
});
