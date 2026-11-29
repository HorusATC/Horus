import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InitialPositionEditor } from "./InitialPositionEditor";
import type { ScenarioAircraft } from "@/types/scenario";

const aircraft: ScenarioAircraft = {
  flightPlan: {
    callsign: "JAL101",
    departureAirport: "RJTT",
    arrivalAirport: "RJAA",
    cruiseAltitude: 31000,
    cruiseSpeed: 450,
    route: [{ fix: "KOITO", action: "CONTINUE" }],
  },
  initialPosition: {
    latitude: 35.5,
    longitude: 139.7,
    altitude: 30999.6,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

describe("InitialPositionEditor", () => {
  it("shows start altitude as whole feet", () => {
    render(<InitialPositionEditor aircraft={aircraft} onUpdate={jest.fn()} />);
    expect(screen.getByDisplayValue("31000")).toBeInTheDocument();
  });

  it("does not save when Alt is blurred without an edit", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    render(<InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />);

    const alt = screen.getByDisplayValue("31000");
    await user.click(alt);
    await user.tab();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("keeps the original altitude when another field is edited", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    render(<InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />);

    const hdg = screen.getByDisplayValue("90");
    await user.clear(hdg);
    await user.type(hdg, "180");
    await user.tab();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith("JAL101", { heading: 180 });
  });

  it("saves a newly typed start altitude", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    render(<InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />);

    const alt = screen.getByDisplayValue("31000");
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.tab();
    expect(onUpdate).toHaveBeenCalledWith("JAL101", { altitude: 32000 });
  });

  it.each([53, 54, 30999] as const)(
    "saves start Alt %s as typed without a 100 ft step rule (M4)",
    async (value) => {
      const user = userEvent.setup();
      const onUpdate = jest.fn();
      render(<InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />);

      const alt = screen.getByDisplayValue("31000");
      expect(alt).not.toHaveAttribute("step", "100");
      await user.clear(alt);
      await user.type(alt, String(value));
      await user.tab();
      expect(onUpdate).toHaveBeenCalledWith("JAL101", { altitude: value });
    }
  );
});
