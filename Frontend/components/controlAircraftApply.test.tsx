"use client";

import React, { useEffect } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InputAircraftInfo from "./inputInfoArea";
import ControlAircraft from "./controlAircraft";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as controlAircraftApi from "@/utility/api/controlAircraft";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

jest.mock("@/utility/api/controlAircraft");

function HandlerRegistrar({
  onRegister,
}: {
  onRegister: (
    callsign: string,
    vec: { altitude: number; groundSpeed: number; heading: number },
    indicatedAirspeedKnots: number | null,
    instructedMach?: number | null
  ) => void;
}) {
  const { registerApplyInstructedVectorHandler } = useSelectedAircraft();
  useEffect(() => {
    const unregister = registerApplyInstructedVectorHandler(onRegister);
    return unregister;
  }, [registerApplyInstructedVectorHandler, onRegister]);
  return null;
}

function StateSetter({
  callsign,
  instructedVector,
  speedMode,
  instructedMach,
}: {
  callsign: string;
  instructedVector: { altitude: number; groundSpeed: number; heading: number };
  speedMode?: "GS" | "IAS" | "MACH";
  instructedMach?: number | null;
}) {
  const { setCallsign, setInstructedVector, setSpeedMode, setInstructedMach } =
    useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
    setInstructedVector(instructedVector);
    if (speedMode !== undefined) {
      setSpeedMode(speedMode);
    }
    if (instructedMach !== undefined) {
      setInstructedMach(instructedMach);
    }
  }, [
    callsign,
    instructedVector,
    speedMode,
    instructedMach,
    setCallsign,
    setInstructedVector,
    setSpeedMode,
    setInstructedMach,
  ]);
  return null;
}

describe("applyInstructedVectorToRadar on control API success", () => {
  it.each([
    [
      "InputAircraftInfo",
      InputAircraftInfo,
      /CONFIRM/i,
      "JAL123",
      { altitude: 35000, groundSpeed: 250, heading: 90 },
    ],
    [
      "ControlAircraft",
      ControlAircraft,
      /EXECUTE COMMAND/i,
      "ANA456",
      { altitude: 39000, groundSpeed: 300, heading: 270 },
    ],
  ] as const)(
    "%s calls applyInstructedVectorToRadar when API succeeds",
    async (_, Component, buttonMatcher, callsign, instructedVector) => {
      const applySpy = jest.fn();
      jest.spyOn(controlAircraftApi, "controlAircraft").mockResolvedValue(true);

      render(
        <SelectedAircraftProvider>
          <HandlerRegistrar onRegister={applySpy} />
          <StateSetter
            callsign={callsign}
            instructedVector={instructedVector}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", {
          name:
            typeof buttonMatcher === "string" ? buttonMatcher : buttonMatcher,
        })
      );

      await waitFor(() => {
        expect(applySpy).toHaveBeenCalledWith(
          callsign,
          instructedVector,
          null,
          null
        );
      });
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s does not call applyInstructedVectorToRadar when API fails",
    async (_, Component, buttonMatcher) => {
      const applySpy = jest.fn();
      jest
        .spyOn(controlAircraftApi, "controlAircraft")
        .mockResolvedValue(false);

      render(
        <SelectedAircraftProvider>
          <HandlerRegistrar onRegister={applySpy} />
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 35000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", {
          name:
            typeof buttonMatcher === "string" ? buttonMatcher : buttonMatcher,
        })
      );

      await waitFor(() => {
        expect(controlAircraftApi.controlAircraft).toHaveBeenCalled();
      });
      expect(applySpy).not.toHaveBeenCalled();
    }
  );
});

describe("pilot altitude 100 ft step", () => {
  beforeEach(() => {
    jest.spyOn(controlAircraftApi, "controlAircraft").mockResolvedValue(true);
    (controlAircraftApi.controlAircraft as jest.Mock).mockClear();
  });

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s accepts a 100 ft multiple and sends it",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(controlAircraftApi.controlAircraft).toHaveBeenCalled();
      });
      const lastCall = jest
        .mocked(controlAircraftApi.controlAircraft)
        .mock.calls.at(-1);
      expect(lastCall).toBeDefined();
      expect(lastCall?.[0]).toBe("JAL123");
      expect(lastCall?.[1]).toMatchObject({ altitude: 3000 });
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s rejects 3050 without sending",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      const alt = screen.getByLabelText("Altitude");
      fireEvent.change(alt, { target: { value: "3050" } });
      expect(alt).toHaveDisplayValue("3050");
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(
          screen.getByText(/Altitude must be a multiple of 100 ft/i)
        ).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
      expect(alt).toHaveDisplayValue("3050");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s keeps an untouched fractional altitude without sending",
    async (_, Component, buttonMatcher) => {
      // Spec instruction-input-integers: fractional strings fail format first.
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 31000.4,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("31000.4");
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("31000.4");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s rejects a negative altitude without sending",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      const alt = screen.getByLabelText("Altitude");
      fireEvent.change(alt, { target: { value: "-100" } });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(
          screen.getByText(/Altitude must be a multiple of 100 ft/i)
        ).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s clears a stale altitude error when the field is edited",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3050" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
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
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s clears a stale altitude error when another aircraft is selected",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      function Switchable() {
        const [callsign, setCallsign] = React.useState("JAL123");
        const [instructedVector, setInstructedVector] = React.useState({
          altitude: 3000,
          groundSpeed: 250,
          heading: 90,
        });
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign={callsign}
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() => {
                setCallsign("ANA456");
                setInstructedVector({
                  altitude: 35000,
                  groundSpeed: 250,
                  heading: 90,
                });
              }}
            >
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Switchable />);

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3050" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(
          screen.getByText(/Altitude must be a multiple of 100 ft/i)
        ).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /switch-aircraft/i })
      );

      await waitFor(() => {
        expect(
          screen.queryByText(/Altitude must be a multiple of 100 ft/i)
        ).not.toBeInTheDocument();
      });
    }
  );
});

describe("pilot instruction integer input (T3–T8)", () => {
  const invalidStrings = ["0x10", "abc", "1e", ""] as const;

  beforeEach(() => {
    jest.spyOn(controlAircraftApi, "controlAircraft").mockResolvedValue(true);
    (controlAircraftApi.controlAircraft as jest.Mock).mockClear();
  });

  async function expectPilotRejectsFieldValue(
    Component: typeof InputAircraftInfo | typeof ControlAircraft,
    buttonMatcher: RegExp,
    label: "Altitude" | "Heading" | "Speed" | "Speed (GS)",
    raw: string
  ) {
    cleanup();
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 3000,
            groundSpeed: 250,
            heading: 90,
          }}
        />
        <Component />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
    });
    fireEvent.change(screen.getByLabelText("Altitude"), {
      target: { value: "3000" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
      target: { value: "250" },
    });
    fireEvent.change(screen.getByLabelText("Heading"), {
      target: { value: "90" },
    });
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: raw },
    });

    await user.click(screen.getByRole("button", { name: buttonMatcher }));
    await waitFor(() => {
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
    });
    expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
    expect(screen.getByLabelText(label)).toHaveDisplayValue(raw);
  }

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T3: %s does not send speed 1e3 as 1 or 1000, nor 250.5 as 250",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      expect("1e3").not.toBe("1");
      expect("1e3").not.toBe("1000");
      expect(parseInt("1e3", 10)).toBe(1);
      expect(Number("1e3")).toBe(1000);
      expect(250.5).not.toBe(250);

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 200,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(
          screen.getByRole("textbox", { name: /^Speed/ })
        ).toHaveDisplayValue("200");
      });

      fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("1e3");

      fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
        target: { value: "250.5" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ groundSpeed: 250 }),
        expect.anything()
      );
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ groundSpeed: 250 })
      );
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T4: %s rejects heading 361 without clamping to 360",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      expect(361).not.toBe(360);

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Heading")).toHaveDisplayValue("90");
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "361" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(screen.getByText(/Heading must be 0–360/i)).toBeInTheDocument();
      });
      expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s rejects invalid altitude strings without POST",
    async (_, Component, buttonMatcher) => {
      for (const raw of invalidStrings) {
        await expectPilotRejectsFieldValue(
          Component,
          buttonMatcher,
          "Altitude",
          raw
        );
      }
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s rejects invalid speed strings without POST",
    async (_, Component, buttonMatcher) => {
      for (const raw of invalidStrings) {
        await expectPilotRejectsFieldValue(
          Component,
          buttonMatcher,
          Component === ControlAircraft ? "Speed (GS)" : "Speed",
          raw
        );
      }
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s rejects invalid heading strings without POST",
    async (_, Component, buttonMatcher) => {
      for (const raw of invalidStrings) {
        await expectPilotRejectsFieldValue(
          Component,
          buttonMatcher,
          "Heading",
          raw
        );
      }
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T5: %s sends legal integers including 090 → 90",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 0,
              groundSpeed: 0,
              heading: 0,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toBeInTheDocument();
      });
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
        target: { value: "250" },
      });
      fireEvent.change(screen.getByLabelText("Heading"), {
        target: { value: "090" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(controlAircraftApi.controlAircraft).toHaveBeenCalled();
      });
      const lastCall = jest
        .mocked(controlAircraftApi.controlAircraft)
        .mock.calls.at(-1);
      expect(lastCall?.[1]).toEqual({
        altitude: 3000,
        groundSpeed: 250,
        heading: 90,
      });
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T7: %s keeps altitude error when another field is edited",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
        target: { value: "260" },
      });
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T8: %s keeps rejected draft when same callsign gets new instructedVector",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      function Harness() {
        const [callsign, setCallsign] = React.useState("JAL123");
        const [instructedVector, setInstructedVector] = React.useState({
          altitude: 3000,
          groundSpeed: 250,
          heading: 90,
        });
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign={callsign}
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() =>
                setInstructedVector({
                  altitude: 35000,
                  groundSpeed: 300,
                  heading: 180,
                })
              }
            >
              same-callsign-new-vector
            </button>
            <button
              type="button"
              onClick={() => {
                setCallsign("ANA456");
                setInstructedVector({
                  altitude: 20000,
                  groundSpeed: 220,
                  heading: 45,
                });
              }}
            >
              switch-aircraft
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Harness />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });

      await user.click(
        screen.getByRole("button", { name: /same-callsign-new-vector/i })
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
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("20000");
      });
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "keeps the other rejected field across same-aircraft props after editing one of two errors in %s",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      function Harness() {
        const [instructedVector, setInstructedVector] = React.useState({
          altitude: 3000,
          groundSpeed: 250,
          heading: 90,
        });
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign="JAL123"
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() =>
                setInstructedVector({
                  altitude: 35000,
                  groundSpeed: 300,
                  heading: 180,
                })
              }
            >
              same-callsign-new-vector
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Harness />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "1e3" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: /^Speed/ }), {
        target: { value: "abc" },
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getAllByText(/Enter a whole number/i)).toHaveLength(2);
      });

      fireEvent.change(screen.getByLabelText("Altitude"), {
        target: { value: "3000" },
      });
      await user.click(
        screen.getByRole("button", { name: /same-callsign-new-vector/i })
      );

      expect(screen.queryAllByText(/Enter a whole number/i)).toHaveLength(1);
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("abc");
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T-P4: %s follows new instructedVector after clearing the last field error without submit",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      const initialVector = {
        altitude: 3000,
        groundSpeed: 250,
        heading: 90,
      };
      const nextVector = {
        altitude: 35000,
        groundSpeed: 300,
        heading: 180,
      };
      expect(initialVector.altitude).not.toBe(nextVector.altitude);
      expect(4000).not.toBe(nextVector.altitude);

      function Harness() {
        const [instructedVector, setInstructedVector] =
          React.useState(initialVector);
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign="JAL123"
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() => setInstructedVector(nextVector)}
            >
              same-callsign-new-vector
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Harness />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("250");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("90");

      await user.clear(screen.getByLabelText("Altitude"));
      await user.type(screen.getByLabelText("Altitude"), "1e3");
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("1e3");
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("250");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("90");

      await user.clear(screen.getByLabelText("Altitude"));
      await user.type(screen.getByLabelText("Altitude"), "4000");
      expect(
        screen.queryByText(/Enter a whole number/i)
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("4000");

      await user.click(
        screen.getByRole("button", { name: /same-callsign-new-vector/i })
      );
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("35000");
      });
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("300");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo],
    ["ControlAircraft", ControlAircraft],
  ] as const)(
    "T8b: %s without rejected draft follows new instructedVector",
    async (_, Component) => {
      const user = userEvent.setup();

      function Harness() {
        const [instructedVector, setInstructedVector] = React.useState({
          altitude: 3000,
          groundSpeed: 250,
          heading: 90,
        });
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign="JAL123"
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() =>
                setInstructedVector({
                  altitude: 35000,
                  groundSpeed: 300,
                  heading: 180,
                })
              }
            >
              update-vector
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Harness />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      await user.click(screen.getByRole("button", { name: /update-vector/i }));
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("35000");
      });
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("300");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("180");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "after success %s follows same-aircraft props with the new saved values",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();

      function Harness() {
        const [instructedVector, setInstructedVector] = React.useState({
          altitude: 3000,
          groundSpeed: 250,
          heading: 90,
        });
        return (
          <SelectedAircraftProvider>
            <StateSetter
              callsign="JAL123"
              instructedVector={instructedVector}
            />
            <Component />
            <button
              type="button"
              onClick={() =>
                setInstructedVector({
                  altitude: 33000,
                  groundSpeed: 310,
                  heading: 200,
                })
              }
            >
              update-vector-after-success
            </button>
          </SelectedAircraftProvider>
        );
      }

      render(<Harness />);
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(controlAircraftApi.controlAircraft).toHaveBeenCalled();
      });
      await user.click(
        screen.getByRole("button", { name: /update-vector-after-success/i })
      );
      await waitFor(() => {
        expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("33000");
      });
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).toHaveDisplayValue("310");
      expect(screen.getByLabelText("Heading")).toHaveDisplayValue("200");
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i, "Speed"],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i, "Speed (GS)"],
  ] as const)(
    "%s ArrowUp/ArrowDown step drafts and preserve invalid rejected drafts",
    async (_, Component, buttonMatcher, speedLabel) => {
      const user = userEvent.setup();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      const altitude = await screen.findByLabelText("Altitude");
      const speed = screen.getByLabelText(speedLabel);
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

      // Digit typing must still work (kills always-step key-guard mutants).
      fireEvent.change(altitude, { target: { value: "" } });
      await user.type(altitude, "5");
      expect(altitude).toHaveDisplayValue("5");

      fireEvent.change(altitude, { target: { value: "1e3" } });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      fireEvent.keyDown(altitude, { key: "ArrowUp" });
      expect(altitude).toHaveDisplayValue("1e3");
      expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s ArrowUp from off-step altitude snaps then EXECUTE/CONFIRM sends snapped value",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      (controlAircraftApi.controlAircraft as jest.Mock).mockClear();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3050,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      const altitude = await screen.findByLabelText("Altitude");
      expect(altitude).toHaveDisplayValue("3050");
      // Literal expected: 3050 ↑ → 3100, not 3150.
      expect(3050 + 100).not.toBe(3100);
      fireEvent.keyDown(altitude, { key: "ArrowUp" });
      expect(altitude).toHaveDisplayValue("3100");

      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(controlAircraftApi.controlAircraft).toHaveBeenCalled();
      });
      const lastCall = jest
        .mocked(controlAircraftApi.controlAircraft)
        .mock.calls.at(-1);
      expect(lastCall?.[1]).toEqual({
        altitude: 3100,
        groundSpeed: 250,
        heading: 90,
      });
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo],
    ["ControlAircraft", ControlAircraft],
  ] as const)("R5: %s untouched blur commits nothing", async (_, Component) => {
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 3000,
            groundSpeed: 250,
            heading: 90,
          }}
        />
        <Component />
      </SelectedAircraftProvider>
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("3000");
    });
    (controlAircraftApi.controlAircraft as jest.Mock).mockClear();
    await blurUntouched(screen.getByLabelText("Altitude"));
    expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
  });

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "T-PH: %s empty altitude has no 0 placeholder and still rejects empty submit",
    async (_, Component, buttonMatcher) => {
      const user = userEvent.setup();
      (controlAircraftApi.controlAircraft as jest.Mock).mockClear();

      render(
        <SelectedAircraftProvider>
          <StateSetter
            callsign="JAL123"
            instructedVector={{
              altitude: 3000,
              groundSpeed: 250,
              heading: 90,
            }}
          />
          <Component />
        </SelectedAircraftProvider>
      );

      const altitude = await screen.findByLabelText("Altitude");
      expect(altitude).not.toHaveAttribute("placeholder", "0");
      expect(
        screen.getByRole("textbox", { name: /^Speed/ })
      ).not.toHaveAttribute("placeholder", "0");
      expect(screen.getByLabelText("Heading")).not.toHaveAttribute(
        "placeholder",
        "0"
      );

      await user.clear(altitude);
      expect(altitude).toHaveDisplayValue("");
      await user.click(screen.getByRole("button", { name: buttonMatcher }));
      await waitFor(() => {
        expect(screen.getByText(/Enter a whole number/i)).toBeInTheDocument();
      });
      expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
    }
  );
});

describe("ControlAircraft Mach speed mode", () => {
  beforeEach(() => {
    jest.spyOn(controlAircraftApi, "controlAircraft").mockResolvedValue(true);
    (controlAircraftApi.controlAircraft as jest.Mock).mockClear();
  });

  it("switches GS / IAS / MACH labels and defaults MACH draft to 0.78", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Speed (GS)")).toHaveDisplayValue("450");
    });
    expect(screen.getByRole("radiogroup", { name: "Speed mode" })).toBeTruthy();

    await user.click(screen.getByRole("radio", { name: "IAS (kt)" }));
    expect(screen.getByLabelText("Speed (IAS)")).toHaveDisplayValue("450");

    await user.click(screen.getByRole("radio", { name: "MACH" }));
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.78");
  });

  it("preserves integer GS draft across MACH switches", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Speed (GS)")).toHaveDisplayValue("450");
    });
    fireEvent.change(screen.getByLabelText("Speed (GS)"), {
      target: { value: "480" },
    });
    await user.click(screen.getByRole("radio", { name: "MACH" }));
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.78");
    await user.click(screen.getByRole("radio", { name: "GS (kt)" }));
    expect(screen.getByLabelText("Speed (GS)")).toHaveDisplayValue("480");
  });

  it("blocks invalid Mach without POST", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await user.click(screen.getByRole("radio", { name: "MACH" }));
    fireEvent.change(screen.getByLabelText("Speed (MACH)"), {
      target: { value: "1.00" },
    });
    await user.click(screen.getByRole("button", { name: /EXECUTE COMMAND/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Enter a Mach number from 0.40 to 0.99/i)
      ).toBeInTheDocument();
    });
    expectNothingCommitted(controlAircraftApi.controlAircraft as jest.Mock);
  });

  it("posts Mach payload and shows Active indicator", async () => {
    const applySpy = jest.fn();
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <HandlerRegistrar onRegister={applySpy} />
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await user.click(screen.getByRole("radio", { name: "MACH" }));
    fireEvent.change(screen.getByLabelText("Speed (MACH)"), {
      target: { value: "0.78" },
    });
    await user.click(screen.getByRole("button", { name: /EXECUTE COMMAND/i }));

    await waitFor(() => {
      expect(controlAircraftApi.controlAircraft).toHaveBeenCalledWith(
        "JAL123",
        { altitude: 35000, groundSpeed: 450, heading: 90 },
        "MACH",
        0.78
      );
    });
    expect(applySpy).toHaveBeenCalledWith(
      "JAL123",
      { altitude: 35000, groundSpeed: 450, heading: 90 },
      null,
      0.78
    );
    expect(screen.getByText("Active: M0.78")).toBeInTheDocument();
  });

  it("prefills Active Mach on selection and clears Mach on GS execute", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
          speedMode="MACH"
          instructedMach={0.78}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Active: M0.78")).toBeInTheDocument();
    });
    await user.click(screen.getByRole("radio", { name: "MACH" }));
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.78");

    await user.click(screen.getByRole("radio", { name: "GS (kt)" }));
    await user.click(screen.getByRole("button", { name: /EXECUTE COMMAND/i }));
    await waitFor(() => {
      expect(controlAircraftApi.controlAircraft).toHaveBeenCalledWith(
        "JAL123",
        expect.objectContaining({ groundSpeed: 450 }),
        "GS",
        null
      );
    });
    await waitFor(() => {
      expect(screen.queryByText("Active: M0.78")).not.toBeInTheDocument();
    });
  });

  it("keeps rejected Mach draft across same-aircraft instructedVector refresh", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [instructedVector, setInstructedVector] = React.useState({
        altitude: 35000,
        groundSpeed: 450,
        heading: 90,
      });
      return (
        <SelectedAircraftProvider>
          <StateSetter callsign="JAL123" instructedVector={instructedVector} />
          <ControlAircraft />
          <button
            type="button"
            onClick={() =>
              setInstructedVector({
                altitude: 36000,
                groundSpeed: 460,
                heading: 100,
              })
            }
          >
            same-callsign-new-vector
          </button>
        </SelectedAircraftProvider>
      );
    }

    render(<Harness />);
    await user.click(screen.getByRole("radio", { name: "MACH" }));
    fireEvent.change(screen.getByLabelText("Speed (MACH)"), {
      target: { value: "abc" },
    });
    await user.click(screen.getByRole("button", { name: /EXECUTE COMMAND/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Enter a Mach number from 0.40 to 0.99/i)
      ).toBeInTheDocument();
    });
    await user.click(
      screen.getByRole("button", { name: /same-callsign-new-vector/i })
    );
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("abc");
    expect(
      screen.getByText(/Enter a Mach number from 0.40 to 0.99/i)
    ).toBeInTheDocument();
  });

  it("steps Mach draft with ArrowUp and ArrowDown", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await user.click(screen.getByRole("radio", { name: "MACH" }));
    const machInput = screen.getByLabelText("Speed (MACH)");
    expect(machInput).toHaveDisplayValue("0.78");
    machInput.focus();
    await user.keyboard("{ArrowUp}");
    expect(machInput).toHaveDisplayValue("0.79");
    await user.keyboard("{ArrowDown}");
    expect(machInput).toHaveDisplayValue("0.78");
  });

  it("IAS execute clears Mach on radar apply", async () => {
    const applySpy = jest.fn();
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <HandlerRegistrar onRegister={applySpy} />
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 280,
            heading: 90,
          }}
          instructedMach={0.78}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await user.click(screen.getByRole("radio", { name: "IAS (kt)" }));
    await user.click(screen.getByRole("button", { name: /EXECUTE COMMAND/i }));
    await waitFor(() => {
      expect(controlAircraftApi.controlAircraft).toHaveBeenCalledWith(
        "JAL123",
        { altitude: 35000, groundSpeed: 280, heading: 90 },
        "IAS",
        null
      );
    });
    expect(applySpy).toHaveBeenCalledWith(
      "JAL123",
      { altitude: 35000, groundSpeed: 280, heading: 90 },
      280,
      null
    );
  });

  it("resets machDraft to 0.78 when switching to an aircraft without Mach", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [callsign, setCallsign] = React.useState("JAL123");
      const [instructedMach, setInstructedMach] = React.useState<number | null>(
        0.82
      );
      const [instructedVector, setInstructedVector] = React.useState({
        altitude: 35000,
        groundSpeed: 450,
        heading: 90,
      });
      return (
        <SelectedAircraftProvider>
          <StateSetter
            callsign={callsign}
            instructedVector={instructedVector}
            speedMode="MACH"
            instructedMach={instructedMach}
          />
          <ControlAircraft />
          <button
            type="button"
            onClick={() => {
              setCallsign("ANA456");
              setInstructedMach(null);
              setInstructedVector({
                altitude: 20000,
                groundSpeed: 280,
                heading: 45,
              });
            }}
          >
            switch-to-no-mach
          </button>
        </SelectedAircraftProvider>
      );
    }

    render(<Harness />);
    await waitFor(() => {
      expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.82");
    });
    fireEvent.change(screen.getByLabelText("Speed (MACH)"), {
      target: { value: "abc" },
    });
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("abc");

    await user.click(
      screen.getByRole("button", { name: /switch-to-no-mach/i })
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Altitude")).toHaveDisplayValue("20000");
    });
    await user.click(screen.getByRole("radio", { name: "MACH" }));
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.78");
  });

  it("preserves unsent machDraft across MACH -> GS -> MACH on same aircraft", async () => {
    const user = userEvent.setup();
    render(
      <SelectedAircraftProvider>
        <StateSetter
          callsign="JAL123"
          instructedVector={{
            altitude: 35000,
            groundSpeed: 450,
            heading: 90,
          }}
          speedMode="MACH"
          instructedMach={0.78}
        />
        <ControlAircraft />
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.78");
    });
    fireEvent.change(screen.getByLabelText("Speed (MACH)"), {
      target: { value: "0.84" },
    });
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.84");

    await user.click(screen.getByRole("radio", { name: "GS (kt)" }));
    expect(screen.getByLabelText("Speed (GS)")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "MACH" }));
    expect(screen.getByLabelText("Speed (MACH)")).toHaveDisplayValue("0.84");
  });
});
