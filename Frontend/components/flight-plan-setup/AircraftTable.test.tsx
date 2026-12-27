import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { AircraftTable } from "./AircraftTable";
import type { ScenarioAircraft } from "@/types/scenario";

function makeAircraft(
  callsign: string,
  spawnTime?: number | null
): ScenarioAircraft {
  const base: ScenarioAircraft = {
    flightPlan: {
      callsign,
      departureAirport: "RJTT",
      arrivalAirport: "RJAA",
      cruiseAltitude: 35000,
      cruiseSpeed: 450,
      route: [{ fix: "KOITO", action: "CONTINUE" }],
    },
    initialPosition: {
      latitude: 35,
      longitude: 140,
      altitude: 31000,
      heading: 45,
      groundSpeed: 450,
      verticalSpeed: 0,
    },
  };
  if (spawnTime === undefined) {
    return base;
  }
  return { ...base, spawnTime };
}

describe("AircraftTable", () => {
  it.each([
    ["omitted", undefined, "IMMEDIATE"],
    ["null", null, "IMMEDIATE"],
    ["0", 0, "IMMEDIATE"],
    ["60", 60, "T+01:00"],
    ["3665", 3665, "T+01:01:05"],
  ] as const)("shows %s spawnTime as %s badge", (_label, spawnTime, badge) => {
    renderWithLocale(
      <AircraftTable
        aircraft={[makeAircraft("TEST01", spawnTime)]}
        selectedCallsign={null}
        onSelectAircraft={jest.fn()}
      />
    );
    expect(screen.getByText(badge)).toBeInTheDocument();
  });

  it("renders staggered badges for a mixed list", () => {
    renderWithLocale(
      <AircraftTable
        aircraft={[
          makeAircraft("JAL512", 0),
          makeAircraft("ANA101", 60),
          makeAircraft("JAL201", 120),
        ]}
        selectedCallsign="ANA101"
        onSelectAircraft={jest.fn()}
      />
    );
    expect(screen.getByText("IMMEDIATE")).toBeInTheDocument();
    expect(screen.getByText("T+01:00")).toBeInTheDocument();
    expect(screen.getByText("T+02:00")).toBeInTheDocument();
  });

  it("selects an aircraft when its row is clicked", async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const ac = makeAircraft("ANA101", 60);
    renderWithLocale(
      <AircraftTable
        aircraft={[ac]}
        selectedCallsign={null}
        onSelectAircraft={onSelect}
      />
    );
    await user.click(screen.getByText("ANA101"));
    expect(onSelect).toHaveBeenCalledWith(ac);
  });

  it("deletes when Delete is clicked", async () => {
    const user = userEvent.setup();
    const onDelete = jest.fn();
    renderWithLocale(
      <AircraftTable
        aircraft={[makeAircraft("ANA101", 60)]}
        selectedCallsign={null}
        onSelectAircraft={jest.fn()}
        onDeleteAircraft={onDelete}
      />
    );
    await user.click(
      screen.getByRole("button", { name: translate("ja", "fps.table.delete") })
    );
    expect(onDelete).toHaveBeenCalledWith("ANA101");
  });
});
