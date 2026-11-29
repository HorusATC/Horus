"use client";

import React, { useEffect } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InputAircraftInfo from "./inputInfoArea";
import ControlAircraft from "./controlAircraft";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as controlAircraftApi from "@/utility/api/controlAircraft";

jest.mock("@/utility/api/controlAircraft");

function HandlerRegistrar({
  onRegister,
}: {
  onRegister: (
    callsign: string,
    vec: { altitude: number; groundSpeed: number; heading: number },
    indicatedAirspeedKnots: number | null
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
}: {
  callsign: string;
  instructedVector: { altitude: number; groundSpeed: number; heading: number };
}) {
  const { setCallsign, setInstructedVector } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
    setInstructedVector(instructedVector);
  }, [callsign, instructedVector, setCallsign, setInstructedVector]);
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
        expect(applySpy).toHaveBeenCalledWith(callsign, instructedVector, null);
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
      });
      expect(screen.getByLabelText("Altitude")).toHaveAttribute("step", "100");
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
      });
      const alt = screen.getByLabelText("Altitude");
      fireEvent.change(alt, { target: { value: "3050" } });
      expect(alt).toHaveValue(3050);
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(
          screen.getByText(/Altitude must be a multiple of 100 ft/i)
        ).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
      expect(alt).toHaveValue(3050);
    }
  );

  it.each([
    ["InputAircraftInfo", InputAircraftInfo, /CONFIRM/i],
    ["ControlAircraft", ControlAircraft, /EXECUTE COMMAND/i],
  ] as const)(
    "%s keeps an untouched fractional altitude without sending",
    async (_, Component, buttonMatcher) => {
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(31000.4);
      });
      await user.click(screen.getByRole("button", { name: buttonMatcher }));

      await waitFor(() => {
        expect(
          screen.getByText(/Altitude must be a multiple of 100 ft/i)
        ).toBeInTheDocument();
      });
      expect(controlAircraftApi.controlAircraft).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Altitude")).toHaveValue(31000.4);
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
      });
      const alt = screen.getByLabelText("Altitude");
      expect(alt).toHaveAttribute("min", "0");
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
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
        expect(screen.getByLabelText("Altitude")).toHaveValue(3000);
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
