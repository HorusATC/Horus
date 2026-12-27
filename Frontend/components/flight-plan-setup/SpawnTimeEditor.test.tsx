import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { SpawnTimeEditor } from "./SpawnTimeEditor";
import type { ScenarioAircraft } from "@/types/scenario";
import { MAX_SPAWN_TIME_SECONDS } from "@/utility/api/scenario";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

function makeAircraft(spawnTime?: number | null): ScenarioAircraft {
  const base: ScenarioAircraft = {
    flightPlan: {
      callsign: "ANA101",
      departureAirport: "RJBB",
      arrivalAirport: "RJTT",
      cruiseAltitude: 37000,
      cruiseSpeed: 460,
      route: [{ fix: "ABENO", action: "CONTINUE" }],
    },
    initialPosition: {
      latitude: 34.59,
      longitude: 135.7,
      altitude: 37000,
      heading: 90,
      groundSpeed: 460,
      verticalSpeed: 0,
    },
  };
  if (spawnTime === undefined) {
    return base;
  }
  return { ...base, spawnTime };
}

describe("SpawnTimeEditor", () => {
  it("returns null when no aircraft is selected", () => {
    const { container } = renderWithLocale(
      <SpawnTimeEditor aircraft={null} onUpdate={jest.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows IMMEDIATE preview for omitted spawnTime", () => {
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft()} onUpdate={jest.fn()} />
    );
    expect(screen.getByDisplayValue("0")).toBeInTheDocument();
    expect(screen.getByText("IMMEDIATE")).toBeInTheDocument();
    expect(
      screen.getByText(
        translate("ja", "fps.spawn.helper", { callsign: "ANA101" })
      )
    ).toBeInTheDocument();
  });

  it("shows T+01:00 preview for spawnTime 60", () => {
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft(60)} onUpdate={jest.fn()} />
    );
    expect(screen.getByDisplayValue("60")).toBeInTheDocument();
    expect(screen.getByText(/T\+01:00/)).toBeInTheDocument();
  });

  it("commits a valid spawnTime on blur", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft(0)} onUpdate={onUpdate} />
    );

    const input = screen.getByLabelText(translate("ja", "fps.spawn.label"));
    await user.clear(input);
    await user.type(input, "90");
    await user.tab();
    expect(onUpdate).toHaveBeenCalledWith("ANA101", 90);
  });

  it.each(["-1", "1.5", String(MAX_SPAWN_TIME_SECONDS + 1)] as const)(
    "rejects %s without committing",
    async (text) => {
      const user = userEvent.setup();
      const onUpdate = jest.fn();
      renderWithLocale(
        <SpawnTimeEditor aircraft={makeAircraft(60)} onUpdate={onUpdate} />
      );

      const input = screen.getByLabelText(translate("ja", "fps.spawn.label"));
      await user.clear(input);
      await user.type(input, text);
      await user.tab();
      expect(onUpdate).not.toHaveBeenCalled();
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("alert")).toBeInTheDocument();
    }
  );

  it("cancels a blank blur back to the stored display", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft(60)} onUpdate={onUpdate} />
    );

    const input = screen.getByLabelText(translate("ja", "fps.spawn.label"));
    await user.clear(input);
    await user.tab();
    expectNothingCommitted(onUpdate);
    expect(input).toHaveValue("60");
  });

  it("does not save when blurred without an edit", async () => {
    const onUpdate = jest.fn();
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft(60)} onUpdate={onUpdate} />
    );

    await blurUntouched(
      screen.getByLabelText(translate("ja", "fps.spawn.label"))
    );
    expectNothingCommitted(onUpdate);
  });

  it("accepts boundary values 0 and MAX_SPAWN_TIME_SECONDS", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(
      <SpawnTimeEditor aircraft={makeAircraft(60)} onUpdate={onUpdate} />
    );

    const input = screen.getByLabelText(translate("ja", "fps.spawn.label"));
    await user.clear(input);
    await user.type(input, "0");
    await user.tab();
    expect(onUpdate).toHaveBeenCalledWith("ANA101", 0);
    onUpdate.mockClear();

    await user.clear(input);
    await user.type(input, String(MAX_SPAWN_TIME_SECONDS));
    await user.tab();
    expect(onUpdate).toHaveBeenCalledWith("ANA101", MAX_SPAWN_TIME_SECONDS);
  });

  it("resets buffer and error when switching aircraft after an invalid edit", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    const ana = makeAircraft(60);
    const jal: ScenarioAircraft = {
      ...makeAircraft(120),
      flightPlan: {
        ...makeAircraft(120).flightPlan,
        callsign: "JAL201",
      },
    };

    const { rerender } = renderWithLocale(
      <SpawnTimeEditor aircraft={ana} onUpdate={onUpdate} />
    );
    const input = screen.getByLabelText(translate("ja", "fps.spawn.label"));
    await user.clear(input);
    await user.type(input, "-1");
    await user.tab();
    expect(input).toHaveValue("-1");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expectNothingCommitted(onUpdate);

    rerender(<SpawnTimeEditor aircraft={jal} onUpdate={onUpdate} />);
    expect(screen.getByDisplayValue("120")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("-1")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
