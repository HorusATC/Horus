import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OdGroupSection } from "./OdGroupSection";
import type { ScenarioAircraft } from "@/types/scenario";

const aircraft: ScenarioAircraft[] = [
  {
    flightPlan: {
      callsign: "JAL101",
      departureAirport: "RJTT",
      arrivalAirport: "RJAA",
      cruiseAltitude: 35000,
      cruiseSpeed: 450,
      route: [{ fix: "KOITO", action: "CONTINUE" }],
    },
    initialPosition: {
      latitude: 35.5,
      longitude: 139.7,
      altitude: 35000,
      heading: 90,
      groundSpeed: 450,
      verticalSpeed: 0,
    },
  },
];

function renderGroup(
  routeByOd: Map<
    string,
    { waypoints: string[]; cruiseAltitude: number; cruiseSpeed: number }
  >,
  onRouteChange = jest.fn()
) {
  render(
    <OdGroupSection
      origin="RJTT"
      destination="RJAA"
      aircraft={aircraft}
      routesDiverge={false}
      expanded
      onToggleExpanded={jest.fn()}
      selectedCallsign={null}
      onSelectAircraft={jest.fn()}
      atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
      routeByOd={routeByOd}
      onRouteChange={onRouteChange}
    />
  );
  return onRouteChange;
}

describe("OdGroupSection cruise altitude 100 ft step", () => {
  it("accepts a 100 ft multiple and applies it to the group", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 35000, cruiseSpeed: 450 },
      ],
    ]);
    const onRouteChange = renderGroup(routeByOd);

    const alt = screen.getByLabelText("Group cruise altitude (ft)");
    expect(alt).toHaveAttribute("step", "100");
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.click(
      screen.getByRole("button", { name: /Apply same route to all/i })
    );

    expect(onRouteChange).toHaveBeenCalledWith("RJTT→RJAA", {
      waypoints: ["KOITO"],
      cruiseAltitude: 32000,
      cruiseSpeed: 450,
    });
  });

  it("rejects an off-step cruise such as 3050 without saving", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 35000, cruiseSpeed: 450 },
      ],
    ]);
    const onRouteChange = renderGroup(routeByOd);

    const alt = screen.getByLabelText("Group cruise altitude (ft)");
    expect(alt).toHaveAttribute("min", "0");
    await user.clear(alt);
    await user.type(alt, "3050");
    await user.click(
      screen.getByRole("button", { name: /Apply same route to all/i })
    );

    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expect(onRouteChange).not.toHaveBeenCalled();
    expect(alt).toHaveValue(3050);
  });

  it("does not leak a rejected 3050 cruise into a later speed apply", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 35000, cruiseSpeed: 450 },
      ],
    ]);
    const onRouteChange = renderGroup(routeByOd);

    const alt = screen.getByLabelText("Group cruise altitude (ft)");
    await user.clear(alt);
    await user.type(alt, "3050");
    await user.click(
      screen.getByRole("button", { name: /Apply same route to all/i })
    );
    expect(onRouteChange).not.toHaveBeenCalled();

    const spd = screen.getByLabelText("Group cruise speed (kts)");
    await user.clear(spd);
    await user.type(spd, "460");
    await user.click(
      screen.getByRole("button", { name: /Apply same route to all/i })
    );

    expect(onRouteChange).toHaveBeenCalledWith("RJTT→RJAA", {
      waypoints: ["KOITO"],
      cruiseAltitude: 35000,
      cruiseSpeed: 460,
    });
    expect(onRouteChange).not.toHaveBeenCalledWith(
      "RJTT→RJAA",
      expect.objectContaining({ cruiseAltitude: 3050 })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("keeps an untouched fractional cruise altitude on apply (M3)", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 31000.4, cruiseSpeed: 450 },
      ],
    ]);
    const onRouteChange = renderGroup(routeByOd);

    const alt = screen.getByLabelText("Group cruise altitude (ft)");
    expect(alt).toHaveValue(31000.4);
    await user.click(
      screen.getByRole("button", { name: /Apply same route to all/i })
    );

    expect(onRouteChange).toHaveBeenCalledWith("RJTT→RJAA", {
      waypoints: ["KOITO"],
      cruiseAltitude: 31000.4,
      cruiseSpeed: 450,
    });
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });
});
