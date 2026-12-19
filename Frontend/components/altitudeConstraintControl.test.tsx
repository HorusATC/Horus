import React, { useEffect } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AltitudeConstraintControl from "./altitudeConstraintControl";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as altitudeConstraintApi from "@/utility/api/altitudeConstraint";
import type { AltitudeConstraintResult } from "@/utility/api/altitudeConstraint";
import * as flightPlanApi from "@/utility/api/flightPlan";
import {
  FLIGHT_PLAN_CHANGED_EVENT,
  notifyFlightPlanChanged,
} from "@/utility/api/flightPlanChanged";
import type { FlightPlanStatus } from "@/utility/api/flightPlan";

jest.mock("@/utility/api/altitudeConstraint");
jest.mock("@/utility/api/flightPlan", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/flightPlan")>(
    "@/utility/api/flightPlan"
  );
  return {
    ...actual,
    fetchFlightPlan: jest.fn(),
  };
});

const fetchFlightPlan = flightPlanApi.fetchFlightPlan as jest.MockedFunction<
  typeof flightPlanApi.fetchFlightPlan
>;
const postAltitudeConstraint =
  altitudeConstraintApi.postAltitudeConstraint as jest.MockedFunction<
    typeof altitudeConstraintApi.postAltitudeConstraint
  >;

function CallsignSetter({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function mount(callsign: string | null = "JAL505") {
  return render(
    <SelectedAircraftProvider>
      <CallsignSetter callsign={callsign} />
      <AltitudeConstraintControl />
    </SelectedAircraftProvider>
  );
}

const basePlan: FlightPlanStatus = {
  callsign: "JAL505",
  navigationMode: "FLIGHT_PLAN",
  hasFlightPlan: true,
  remainingWaypoints: ["GODIN", "CHIPS", "COLOR"],
  route: [
    {
      fix: "GODIN",
      latitude: 1,
      longitude: 2,
      constraint: "AT",
      altitude: 15000,
    },
    {
      fix: "CHIPS",
      latitude: 1,
      longitude: 2,
      constraint: "NONE",
    },
    {
      fix: "COLOR",
      latitude: 1,
      longitude: 2,
    },
  ],
};

async function openPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /CROSSING ALTITUDE/i }));
}

describe("AltitudeConstraintControl", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    fetchFlightPlan.mockReset();
    postAltitudeConstraint.mockReset();
    fetchFlightPlan.mockResolvedValue(basePlan);
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  it("is closed by default with compact summary and does not fetch until opened", () => {
    view = mount();
    expect(screen.getByText("CROSSING ALTITUDE")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(fetchFlightPlan).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("altitude-constraint-form")
    ).not.toBeInTheDocument();
  });

  it("fetches on open and shows waypoint options with constraints", async () => {
    const user = userEvent.setup();
    view = mount();
    await openPanel(user);

    await waitFor(() => {
      expect(fetchFlightPlan).toHaveBeenCalledWith(
        "JAL505",
        expect.any(AbortSignal)
      );
    });
    expect(
      await screen.findByTestId("altitude-constraint-form")
    ).toBeInTheDocument();
    const fixSelect = screen.getByTestId("altitude-constraint-fix");
    expect(fixSelect).toHaveTextContent("1. GODIN (AT 15000 ft)");
    expect(fixSelect).toHaveTextContent("2. CHIPS (NONE)");
    expect(fixSelect).toHaveTextContent("3. COLOR (NONE)");
    expect(screen.getByText("1 SET")).toBeInTheDocument();
  });

  it("syncs constraint and altitude when a waypoint is selected", async () => {
    const user = userEvent.setup();
    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");

    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "0"
    );
    expect(screen.getByTestId("altitude-constraint-type")).toHaveValue("AT");
    expect(screen.getByLabelText("Crossing altitude ft")).toHaveValue("15000");

    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    expect(screen.getByTestId("altitude-constraint-type")).toHaveValue("AT");
    expect(screen.getByLabelText("Crossing altitude ft")).toHaveValue("10000");
  });

  it("SET RESTRICTION flushes typed altitude and posts with altitudeFt", async () => {
    const user = userEvent.setup();
    postAltitudeConstraint.mockResolvedValue({
      ok: true,
      data: {
        success: true,
        callsign: "JAL505",
        fix: "CHIPS",
        waypointIndex: 1,
        constraint: "AT_OR_BELOW",
        altitudeFt: 13000,
        previousConstraint: "NONE",
        previousAltitudeFt: null,
        navigationMode: "FLIGHT_PLAN",
        unreachableAltitudeConstraints: [],
      },
    });
    fetchFlightPlan.mockResolvedValueOnce(basePlan).mockResolvedValue({
      ...basePlan,
      route: [
        basePlan.route![0]!,
        {
          fix: "CHIPS",
          latitude: 1,
          longitude: 2,
          constraint: "AT_OR_BELOW",
          altitude: 13000,
        },
        basePlan.route![2]!,
      ],
    });

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-type"),
      "AT_OR_BELOW"
    );

    const altitude = screen.getByLabelText("Crossing altitude ft");
    await user.clear(altitude);
    await user.type(altitude, "13000");

    const notifySpy = jest.spyOn(window, "dispatchEvent");
    await user.click(screen.getByTestId("altitude-constraint-set"));

    await waitFor(() => {
      expect(postAltitudeConstraint).toHaveBeenCalledWith(
        "JAL505",
        { fix: "CHIPS", constraint: "AT_OR_BELOW", altitudeFt: 13000 },
        expect.any(AbortSignal)
      );
    });
    expect(
      notifySpy.mock.calls.some(
        (call) =>
          call[0] instanceof CustomEvent &&
          call[0].type === FLIGHT_PLAN_CHANGED_EVENT
      )
    ).toBe(true);
    expect(
      await screen.findByTestId("altitude-constraint-feedback")
    ).toHaveTextContent("SET CHIPS AT_OR_BELOW 13000 ft");
    await waitFor(() => {
      expect(fetchFlightPlan).toHaveBeenCalledTimes(2);
    });
    notifySpy.mockRestore();
  });

  it("CLEAR RESTRICTION omits altitudeFt and is disabled for NONE", async () => {
    const user = userEvent.setup();
    postAltitudeConstraint.mockResolvedValue({
      ok: true,
      data: {
        success: true,
        callsign: "JAL505",
        fix: "GODIN",
        waypointIndex: 0,
        constraint: "NONE",
        altitudeFt: null,
        previousConstraint: "AT",
        previousAltitudeFt: 15000,
        navigationMode: "FLIGHT_PLAN",
        unreachableAltitudeConstraints: [],
      },
    });

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");

    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    expect(screen.getByTestId("altitude-constraint-clear")).toBeDisabled();

    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "0"
    );
    expect(screen.getByTestId("altitude-constraint-clear")).toBeEnabled();
    await user.click(screen.getByTestId("altitude-constraint-clear"));

    await waitFor(() => {
      expect(postAltitudeConstraint).toHaveBeenCalledWith(
        "JAL505",
        { fix: "GODIN", constraint: "NONE" },
        expect.any(AbortSignal)
      );
    });
    const body = postAltitudeConstraint.mock.calls[0]![1] as Record<
      string,
      unknown
    >;
    expect(Object.prototype.hasOwnProperty.call(body, "altitudeFt")).toBe(
      false
    );
    expect(
      await screen.findByTestId("altitude-constraint-feedback")
    ).toHaveTextContent("CLEARED GODIN (was AT 15000 ft)");
  });

  it("shows UNABLE ALT and navigationMode hint after success", async () => {
    const user = userEvent.setup();
    postAltitudeConstraint.mockResolvedValue({
      ok: true,
      data: {
        success: true,
        callsign: "JAL505",
        fix: "CHIPS",
        waypointIndex: 1,
        constraint: "AT",
        altitudeFt: 5000,
        previousConstraint: "NONE",
        previousAltitudeFt: null,
        navigationMode: "HEADING",
        unreachableAltitudeConstraints: ["CHIPS", "COLOR"],
      },
    });

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    await user.click(screen.getByTestId("altitude-constraint-set"));

    expect(
      await screen.findByTestId("altitude-constraint-unable")
    ).toHaveTextContent("UNABLE ALT: CHIPS, COLOR");
    expect(
      screen.getByTestId("altitude-constraint-nav-hint")
    ).toHaveTextContent("RESUME OWN NAVIGATION");
  });

  it.each(["DIRECT_TO", "HOLDING"] as const)(
    "shows nav hint for %s",
    async (navigationMode) => {
      const user = userEvent.setup();
      postAltitudeConstraint.mockResolvedValue({
        ok: true,
        data: {
          success: true,
          callsign: "JAL505",
          fix: "CHIPS",
          waypointIndex: 1,
          constraint: "AT",
          altitudeFt: 10000,
          previousConstraint: "NONE",
          previousAltitudeFt: null,
          navigationMode,
          unreachableAltitudeConstraints: [],
        },
      });

      view = mount();
      await openPanel(user);
      await screen.findByTestId("altitude-constraint-form");
      await user.selectOptions(
        screen.getByTestId("altitude-constraint-fix"),
        "1"
      );
      await user.click(screen.getByTestId("altitude-constraint-set"));

      expect(
        await screen.findByTestId("altitude-constraint-nav-hint")
      ).toBeInTheDocument();
      view?.unmount();
      view = null;
    }
  );

  it("guards double submit while a request is in flight", async () => {
    const user = userEvent.setup();
    let resolvePost: (value: AltitudeConstraintResult) => void = () => {};
    postAltitudeConstraint.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    await user.click(screen.getByTestId("altitude-constraint-set"));

    expect(screen.getByTestId("altitude-constraint-set")).toBeDisabled();
    expect(postAltitudeConstraint).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId("altitude-constraint-set"));
    expect(postAltitudeConstraint).toHaveBeenCalledTimes(1);

    act(() => {
      resolvePost({
        ok: true,
        data: {
          success: true,
          callsign: "JAL505",
          fix: "CHIPS",
          waypointIndex: 1,
          constraint: "AT",
          altitudeFt: 10000,
          previousConstraint: "NONE",
          previousAltitudeFt: null,
          navigationMode: "FLIGHT_PLAN",
          unreachableAltitudeConstraints: [],
        },
      });
    });
  });

  it("ignores stale fetch results after callsign switch", async () => {
    const user = userEvent.setup();
    let resolveFirst: (value: FlightPlanStatus) => void = () => {};
    fetchFlightPlan.mockImplementationOnce(
      () =>
        new Promise<FlightPlanStatus>((resolve) => {
          resolveFirst = resolve;
        })
    );
    fetchFlightPlan.mockResolvedValue({
      ...basePlan,
      callsign: "ANA404",
      route: [
        {
          fix: "AKSEL",
          latitude: 1,
          longitude: 2,
          constraint: "NONE",
        },
      ],
      remainingWaypoints: ["AKSEL"],
    });

    function Harness() {
      const [cs, setCs] = React.useState<string | null>("JAL505");
      return (
        <SelectedAircraftProvider>
          <CallsignSetter callsign={cs} />
          <button type="button" onClick={() => setCs("ANA404")}>
            switch-ac
          </button>
          <AltitudeConstraintControl />
        </SelectedAircraftProvider>
      );
    }

    view = render(<Harness />);
    await openPanel(user);
    expect(fetchFlightPlan).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "switch-ac" }));

    act(() => {
      resolveFirst(basePlan);
    });

    await waitFor(() => {
      expect(screen.getByTestId("altitude-constraint-fix")).toHaveTextContent(
        "AKSEL"
      );
    });
    expect(screen.queryByText(/GODIN/)).not.toBeInTheDocument();
  });

  it("does not apply post error after callsign switch aborts in-flight request", async () => {
    const user = userEvent.setup();
    let resolvePost: (value: AltitudeConstraintResult) => void = () => {};
    postAltitudeConstraint.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );

    function Harness() {
      const [cs, setCs] = React.useState<string | null>("JAL505");
      return (
        <SelectedAircraftProvider>
          <CallsignSetter callsign={cs} />
          <button type="button" onClick={() => setCs("ANA404")}>
            switch-ac
          </button>
          <AltitudeConstraintControl />
        </SelectedAircraftProvider>
      );
    }

    view = render(<Harness />);
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    await user.click(screen.getByTestId("altitude-constraint-set"));

    await user.click(screen.getByRole("button", { name: "switch-ac" }));

    act(() => {
      resolvePost({
        ok: false,
        status: 409,
        message: "stale error must not appear",
      });
    });

    expect(screen.queryByText("stale error must not appear")).toBeNull();
  });

  it.each([
    [400, "Invalid altitude"],
    [404, "Aircraft not found"],
    [409, "Fix already passed"],
  ] as const)("displays %s error message", async (status, message) => {
    const user = userEvent.setup();
    postAltitudeConstraint.mockResolvedValue({
      ok: false,
      status,
      message,
    });

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "1"
    );
    await user.click(screen.getByTestId("altitude-constraint-set"));

    expect(
      await screen.findByTestId("altitude-constraint-error")
    ).toHaveTextContent(message);
  });

  it("shows empty state when there is no active flight plan", async () => {
    const user = userEvent.setup();
    fetchFlightPlan.mockResolvedValue({
      callsign: "JAL505",
      navigationMode: "HEADING",
      hasFlightPlan: false,
    });

    view = mount();
    await openPanel(user);

    expect(
      await screen.findByTestId("altitude-constraint-empty")
    ).toHaveTextContent("No active flight plan");
    expect(screen.getByText("NO PLAN")).toBeInTheDocument();
  });

  it("notes duplicate fix names among remaining waypoints", async () => {
    const user = userEvent.setup();
    fetchFlightPlan.mockResolvedValue({
      ...basePlan,
      remainingWaypoints: ["REGZA", "FOO", "REGZA"],
      route: [
        { fix: "REGZA", latitude: 1, longitude: 2, constraint: "NONE" },
        { fix: "FOO", latitude: 1, longitude: 2, constraint: "NONE" },
        {
          fix: "REGZA",
          latitude: 1,
          longitude: 2,
          constraint: "AT",
          altitude: 9000,
        },
      ],
    });

    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "2"
    );

    expect(
      screen.getByTestId("altitude-constraint-duplicate-note")
    ).toHaveTextContent("first remaining occurrence");
  });

  it("refetches on horus:flight-plan-changed while open", async () => {
    const user = userEvent.setup();
    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    const callsAfterOpen = fetchFlightPlan.mock.calls.length;

    act(() => {
      notifyFlightPlanChanged("JAL505");
    });

    await waitFor(() => {
      expect(fetchFlightPlan.mock.calls.length).toBeGreaterThan(callsAfterOpen);
    });
  });

  it("disables SET when no waypoint is selected", async () => {
    const user = userEvent.setup();
    view = mount();
    await openPanel(user);
    await screen.findByTestId("altitude-constraint-form");
    expect(screen.getByTestId("altitude-constraint-set")).toBeDisabled();
  });

  it("shows select-aircraft empty copy when none selected", async () => {
    const user = userEvent.setup();
    view = mount(null);
    await openPanel(user);
    expect(screen.getByText("Select aircraft")).toBeInTheDocument();
    expect(fetchFlightPlan).not.toHaveBeenCalled();
  });
});
