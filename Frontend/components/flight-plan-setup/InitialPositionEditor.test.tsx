import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { InitialPositionEditor } from "./InitialPositionEditor";
import type { ScenarioAircraft } from "@/types/scenario";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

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
    renderWithLocale(
      <InitialPositionEditor aircraft={aircraft} onUpdate={jest.fn()} />
    );
    expect(screen.getByDisplayValue("31000")).toBeInTheDocument();
  });

  it("does not save when Alt is blurred without an edit", async () => {
    const onUpdate = jest.fn();
    renderWithLocale(
      <InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />
    );

    await blurUntouched(screen.getByDisplayValue("31000"));
    expectNothingCommitted(onUpdate);
  });

  it("keeps the original altitude when another field is edited", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(
      <InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />
    );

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
    renderWithLocale(
      <InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />
    );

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
      renderWithLocale(
        <InitialPositionEditor aircraft={aircraft} onUpdate={onUpdate} />
      );

      const alt = screen.getByDisplayValue("31000");
      expect(alt).not.toHaveAttribute("step", "100");
      await user.clear(alt);
      await user.type(alt, String(value));
      await user.tab();
      expect(onUpdate).toHaveBeenCalledWith("JAL101", { altitude: value });
    }
  );

  it("resets Lat buffer and error when switching aircraft after an invalid edit", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    const ana101: ScenarioAircraft = {
      ...aircraft,
      flightPlan: { ...aircraft.flightPlan, callsign: "ANA101" },
      initialPosition: { ...aircraft.initialPosition, latitude: 35.5 },
    };
    const jal202: ScenarioAircraft = {
      ...aircraft,
      flightPlan: { ...aircraft.flightPlan, callsign: "JAL202" },
      initialPosition: {
        ...aircraft.initialPosition,
        latitude: 34.677644,
      },
    };
    expect(ana101.initialPosition.latitude).not.toBe(
      jal202.initialPosition.latitude
    );

    const { rerender } = renderWithLocale(
      <InitialPositionEditor aircraft={ana101} onUpdate={onUpdate} />
    );
    const lat = screen.getByDisplayValue("35.5");
    await user.clear(lat);
    await user.type(lat, "999");
    await user.tab();
    expect(lat).toHaveValue("999");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expectNothingCommitted(onUpdate);

    rerender(<InitialPositionEditor aircraft={jal202} onUpdate={onUpdate} />);
    expect(screen.getByDisplayValue("34.677644")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("999")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
