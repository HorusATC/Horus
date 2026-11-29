import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AircraftRouteEditor } from "./AircraftRouteEditor";
import type { ScenarioAircraft } from "@/types/scenario";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

const aircraft: ScenarioAircraft = {
  flightPlan: {
    callsign: "JAL101",
    departureAirport: "RJTT",
    arrivalAirport: "RJAA",
    cruiseAltitude: 31000,
    cruiseSpeed: 450,
    route: [
      { fix: "KOITO", action: "CONTINUE" },
      { fix: "BOKJO", action: "CONTINUE" },
    ],
  },
  initialPosition: {
    latitude: 35.5,
    longitude: 139.7,
    altitude: 31000,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

describe("AircraftRouteEditor", () => {
  it("shows cruise altitude as whole feet when the plan has float noise", () => {
    const noisy: ScenarioAircraft = {
      ...aircraft,
      flightPlan: {
        ...aircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    render(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={jest.fn()}
      />
    );
    expect(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" })
    ).toHaveValue(31000);
  });

  it("does not save when cruise altitude is blurred without an edit", async () => {
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...aircraft,
      flightPlan: {
        ...aircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    render(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await blurUntouched(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" })
    );
    expectNothingCommitted(onApplyRoute);
  });

  it("keeps the original cruise altitude when only cruise speed is edited", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...aircraft,
      flightPlan: {
        ...aircraft.flightPlan,
        cruiseAltitude: 30999.6,
        cruiseSpeed: 450,
      },
    };
    render(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.clear(
      screen.getByRole("spinbutton", { name: "Cruise speed (kt)" })
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Cruise speed (kt)" }),
      "460"
    );
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: 30999.6,
        cruiseSpeed: 460,
      },
      undefined
    );
  });

  it("saves a newly typed cruise altitude", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...aircraft,
      flightPlan: {
        ...aircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    render(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("spinbutton", {
      name: "Cruise altitude (ft)",
    });
    expect(alt).toHaveAttribute("step", "100");
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: 32000,
        cruiseSpeed: 450,
      },
      undefined
    );
  });

  it("rejects an off-step cruise altitude such as 3050 without saving", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("spinbutton", {
      name: "Cruise altitude (ft)",
    });
    expect(alt).toHaveAttribute("min", "0");
    await user.clear(alt);
    await user.type(alt, "3050");
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expect(onApplyRoute).not.toHaveBeenCalled();
    expect(alt).toHaveValue(3050);
  });

  it("does not leak a rejected 3050 cruise into a later speed save", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("spinbutton", {
      name: "Cruise altitude (ft)",
    });
    await user.clear(alt);
    await user.type(alt, "3050");
    await user.tab();
    expect(onApplyRoute).not.toHaveBeenCalled();

    const spd = screen.getByRole("spinbutton", { name: "Cruise speed (kt)" });
    await user.clear(spd);
    await user.type(spd, "460");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: 31000,
        cruiseSpeed: 460,
      },
      undefined
    );
    expect(onApplyRoute).not.toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: 3050 }),
      expect.anything()
    );
  });

  it("does not leak a rejected 3050 cruise into a later route reorder", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("spinbutton", {
      name: "Cruise altitude (ft)",
    });
    await user.clear(alt);
    await user.type(alt, "3050");
    await user.tab();
    onApplyRoute.mockClear();

    await user.click(screen.getByRole("button", { name: "Move KOITO later" }));
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: 31000,
        cruiseSpeed: 450,
      },
      undefined
    );
    expect(onApplyRoute).not.toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: 3050 }),
      expect.anything()
    );
  });

  it("keeps an untouched fractional cruise altitude without saving (M3)", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...aircraft,
      flightPlan: {
        ...aircraft.flightPlan,
        cruiseAltitude: 31000.4,
      },
    };
    render(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("spinbutton", {
      name: "Cruise altitude (ft)",
    });
    expect(alt).toHaveValue(31000);
    await user.click(alt);
    await user.tab();
    expect(onApplyRoute).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("reorders a fix without a separate apply step", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    expect(
      screen.queryByRole("button", { name: /apply waypoint/i })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Move KOITO later" }));
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: 31000,
        cruiseSpeed: 450,
      },
      undefined
    );
  });

  it("keeps the saved cruise altitude until the field is left with a positive number", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.clear(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" })
    );
    expect(onApplyRoute).not.toHaveBeenCalled();
    await user.tab();
    expect(onApplyRoute).not.toHaveBeenCalled();
    expect(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" })
    ).toHaveValue(31000);

    await user.clear(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" })
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Cruise altitude (ft)" }),
      "32000"
    );
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: 32000,
        cruiseSpeed: 450,
      },
      undefined
    );
  });

  it("removes a fix immediately", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    render(
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.click(screen.getByRole("button", { name: "Remove BOKJO" }));
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO"],
        cruiseAltitude: 31000,
        cruiseSpeed: 450,
      },
      undefined
    );
  });
});
