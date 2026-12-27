import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import DisplayRangeSetting from "@/components/displayRangeSetting";
import {
  DisplayRangeProvider,
  useDisplayRange,
} from "@/context/displayRangeContext";
import { InitialPositionEditor } from "@/components/flight-plan-setup/InitialPositionEditor";
import { SpawnTimeEditor } from "@/components/flight-plan-setup/SpawnTimeEditor";
import { AircraftRouteEditor } from "@/components/flight-plan-setup/AircraftRouteEditor";
import { OdGroupSection } from "@/components/flight-plan-setup/OdGroupSection";
import FlightPlanControl from "@/components/flightPlanControl";
import AltitudeConstraintControl from "@/components/altitudeConstraintControl";
import { MAX_SPAWN_TIME_SECONDS } from "@/utility/api/scenario";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import type { ScenarioAircraft } from "@/types/scenario";
import { useEffect, useState } from "react";
import * as finalApproachApi from "@/utility/api/finalApproach";
import * as atisApi from "@/utility/api/atis";
import * as flightPlanApi from "@/utility/api/flightPlan";
import { parseNumericText } from "@/utility/input/parseNumericText";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

jest.mock("@/utility/api/finalApproach");
jest.mock("@/utility/api/atis");
jest.mock("@/utility/api/flightPlan");
jest.mock("@/utility/api/altitudeConstraint", () => ({
  postAltitudeConstraint: jest.fn(),
}));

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
    altitude: 31000,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

function StateSetter({ callsign }: { callsign: string }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function RangeProbe() {
  const { displayRange } = useDisplayRange();
  return <span data-testid="range-value">{displayRange.range}</span>;
}

function PositionHarness({ onUpdateSpy }: { onUpdateSpy?: jest.Mock }) {
  const [ac, setAc] = useState(aircraft);
  return (
    <InitialPositionEditor
      aircraft={ac}
      onUpdate={(callsign, pos) => {
        onUpdateSpy?.(callsign, pos);
        setAc((prev) => ({
          ...prev,
          initialPosition: { ...prev.initialPosition, ...pos },
        }));
      }}
    />
  );
}

async function typeAndBlur(
  user: ReturnType<typeof userEvent.setup>,
  el: HTMLElement,
  text: string
) {
  await user.clear(el);
  if (text !== "") {
    await user.type(el, text);
  }
  await user.tab();
}

async function expectStandardBounds(options: {
  user: ReturnType<typeof userEvent.setup>;
  input: () => HTMLElement;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  onNoCommit: () => void;
  storedDisplay: () => string;
}) {
  const { user, input, min, max, onCommit, onNoCommit, storedDisplay } =
    options;
  await typeAndBlur(user, input(), String(min));
  onCommit(min);
  await typeAndBlur(user, input(), String(min - 1));
  onNoCommit();
  expect(input()).toHaveAttribute("aria-invalid", "true");
  await typeAndBlur(user, input(), String(max));
  onCommit(max);
  await typeAndBlur(user, input(), String(max + 1));
  onNoCommit();
  expect(input()).toHaveAttribute("aria-invalid", "true");
  await typeAndBlur(user, input(), "1e5");
  onNoCommit();
  expect(input()).toHaveAttribute("aria-invalid", "true");
  await typeAndBlur(user, input(), "");
  onNoCommit();
  expect(input()).toHaveValue(storedDisplay());
}

describe("numericFieldSites", () => {
  beforeEach(() => {
    (atisApi.fetchAtisAll as jest.Mock).mockResolvedValue([
      {
        airportIcao: "RJTT",
        airportName: "Tokyo International Airport",
        runwayInUse: "16R",
        informationIdent: "A",
        text: "ATIS",
        availableRunways: ["16R", "34L"],
      },
    ]);
    (flightPlanApi.resumeNavigation as jest.Mock).mockResolvedValue(true);
  });

  it("displayRange km 10–4000", async () => {
    const user = userEvent.setup();
    render(
      <DisplayRangeProvider>
        <DisplayRangeSetting />
        <RangeProbe />
      </DisplayRangeProvider>
    );
    const input = () => screen.getByLabelText(/DISPLAY RANGE/i);
    let last = Number(screen.getByTestId("range-value").textContent);
    await expectStandardBounds({
      user,
      input,
      min: 10,
      max: 4000,
      onCommit: (value) => {
        expect(screen.getByTestId("range-value")).toHaveTextContent(
          String(value)
        );
        last = value;
      },
      onNoCommit: () => {
        expect(screen.getByTestId("range-value")).toHaveTextContent(
          String(last)
        );
      },
      storedDisplay: () => String(last),
    });
  });

  it("start latitude -90..90", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[0]!;
    let last = 35.5;
    await expectStandardBounds({
      user,
      input,
      min: -90,
      max: 90,
      onCommit: (value) => {
        expect(onUpdate).toHaveBeenCalledWith("JAL101", { latitude: value });
        onUpdate.mockClear();
        last = value;
      },
      onNoCommit: () => {
        expect(onUpdate).not.toHaveBeenCalled();
      },
      storedDisplay: () => String(last),
    });
  });

  it("start longitude -180..180", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[1]!;
    let last = 139.7;
    await expectStandardBounds({
      user,
      input,
      min: -180,
      max: 180,
      onCommit: (value) => {
        expect(onUpdate).toHaveBeenCalledWith("JAL101", { longitude: value });
        onUpdate.mockClear();
        last = value;
      },
      onNoCommit: () => {
        expect(onUpdate).not.toHaveBeenCalled();
      },
      storedDisplay: () => String(last),
    });
  });

  it("start altitude ft 0..60000", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[2]!;
    let last = 31000;
    await expectStandardBounds({
      user,
      input,
      min: 0,
      max: 60000,
      onCommit: (value) => {
        expect(onUpdate).toHaveBeenCalledWith("JAL101", { altitude: value });
        onUpdate.mockClear();
        last = value;
      },
      onNoCommit: () => {
        expect(onUpdate).not.toHaveBeenCalled();
      },
      storedDisplay: () => String(last),
    });
  });

  it("start heading 0 and 1–360 with 360 folded to 0", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[3]!;
    await typeAndBlur(user, input(), "0");
    expect(onUpdate).toHaveBeenCalledWith("JAL101", { heading: 0 });
    onUpdate.mockClear();
    await typeAndBlur(user, input(), "-1");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "360");
    expect(onUpdate).toHaveBeenCalledWith("JAL101", { heading: 0 });
    onUpdate.mockClear();
    await typeAndBlur(user, input(), "361");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "1e5");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(input()).toHaveValue("0");
  });

  it("start ground speed kt 0..1500", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[4]!;
    let last = 450;
    await expectStandardBounds({
      user,
      input,
      min: 0,
      max: 1500,
      onCommit: (value) => {
        expect(onUpdate).toHaveBeenCalledWith("JAL101", {
          groundSpeed: value,
        });
        onUpdate.mockClear();
        last = value;
      },
      onNoCommit: () => {
        expect(onUpdate).not.toHaveBeenCalled();
      },
      storedDisplay: () => String(last),
    });
  });

  it("start vertical speed fpm -15000..15000", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    renderWithLocale(<PositionHarness onUpdateSpy={onUpdate} />);
    const input = () => screen.getAllByRole("textbox")[5]!;
    let last = 0;
    await expectStandardBounds({
      user,
      input,
      min: -15000,
      max: 15000,
      onCommit: (value) => {
        expect(onUpdate).toHaveBeenCalledWith("JAL101", {
          verticalSpeed: value,
        });
        onUpdate.mockClear();
        last = value;
      },
      onNoCommit: () => {
        expect(onUpdate).not.toHaveBeenCalled();
      },
      storedDisplay: () => String(last),
    });
  });

  it("cruise altitude ft 100..45000 in AircraftRouteEditor", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [ac, setAc] = useState(aircraft);
      return (
        <AircraftRouteEditor
          aircraft={ac}
          atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
          fixSources={{ waypoints: [], radioNavAids: [] }}
          onApplyRoute={(route) => {
            setAc((prev) => ({
              ...prev,
              flightPlan: {
                ...prev.flightPlan,
                cruiseAltitude: route.cruiseAltitude,
                cruiseSpeed: route.cruiseSpeed,
                route: route.waypoints.map((fix) => ({
                  fix,
                  action: "CONTINUE" as const,
                })),
              },
            }));
          }}
        />
      );
    }
    renderWithLocale(<Harness />);
    const input = () => screen.getAllByRole("textbox")[2]!;
    let last = 31000;
    await expectStandardBounds({
      user,
      input,
      min: 100,
      max: 45000,
      onCommit: (value) => {
        expect(input()).toHaveValue(String(value));
        last = value;
      },
      onNoCommit: () => {},
      storedDisplay: () => String(last),
    });
  });

  it("cruise speed kt 1..600 in AircraftRouteEditor", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [ac, setAc] = useState(aircraft);
      return (
        <AircraftRouteEditor
          aircraft={ac}
          atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
          fixSources={{ waypoints: [], radioNavAids: [] }}
          onApplyRoute={(route) => {
            setAc((prev) => ({
              ...prev,
              flightPlan: {
                ...prev.flightPlan,
                cruiseAltitude: route.cruiseAltitude,
                cruiseSpeed: route.cruiseSpeed,
                route: route.waypoints.map((fix) => ({
                  fix,
                  action: "CONTINUE" as const,
                })),
              },
            }));
          }}
        />
      );
    }
    renderWithLocale(<Harness />);
    const input = () => screen.getAllByRole("textbox")[3]!;
    let last = 450;
    await expectStandardBounds({
      user,
      input,
      min: 1,
      max: 600,
      onCommit: (value) => {
        expect(input()).toHaveValue(String(value));
        last = value;
      },
      onNoCommit: () => {},
      storedDisplay: () => String(last),
    });
  });

  it("group cruise altitude in OdGroupSection", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 35000, cruiseSpeed: 450 },
      ],
    ]);
    renderWithLocale(
      <OdGroupSection
        origin="RJTT"
        destination="RJAA"
        aircraft={[aircraft]}
        routesDiverge={false}
        expanded
        onToggleExpanded={jest.fn()}
        selectedCallsign={null}
        onSelectAircraft={jest.fn()}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        routeByOd={routeByOd}
        onRouteChange={jest.fn()}
      />
    );
    const alt = () =>
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    let last = 35000;
    await expectStandardBounds({
      user,
      input: alt,
      min: 100,
      max: 45000,
      onCommit: (value) => {
        expect(alt()).toHaveValue(String(value));
        last = value;
      },
      onNoCommit: () => {},
      storedDisplay: () => String(last),
    });
  });

  it("group cruise speed in OdGroupSection", async () => {
    const user = userEvent.setup();
    const routeByOd = new Map([
      [
        "RJTT→RJAA",
        { waypoints: ["KOITO"], cruiseAltitude: 35000, cruiseSpeed: 450 },
      ],
    ]);
    renderWithLocale(
      <OdGroupSection
        origin="RJTT"
        destination="RJAA"
        aircraft={[aircraft]}
        routesDiverge={false}
        expanded
        onToggleExpanded={jest.fn()}
        selectedCallsign={null}
        onSelectAircraft={jest.fn()}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        routeByOd={routeByOd}
        onRouteChange={jest.fn()}
      />
    );
    const spd = () =>
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"));
    let last = 450;
    await expectStandardBounds({
      user,
      input: spd,
      min: 1,
      max: 600,
      onCommit: (value) => {
        expect(spd()).toHaveValue(String(value));
        last = value;
      },
      onNoCommit: () => {},
      storedDisplay: () => String(last),
    });
  });

  it("GO AROUND climb altitude ft 1000..45000", async () => {
    const user = userEvent.setup();
    (finalApproachApi.goAround as jest.Mock).mockResolvedValue({ ok: true });
    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL123" />
        <FlightPlanControl />
      </SelectedAircraftProvider>
    );
    const input = () => screen.getByLabelText(/GO AROUND climb altitude ft/i);
    let last = 3000;
    await typeAndBlur(user, input(), "1000");
    last = 1000;
    await typeAndBlur(user, input(), "999");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /GO AROUND/i })).toBeDisabled();
    await typeAndBlur(user, input(), "45000");
    last = 45000;
    await typeAndBlur(user, input(), "45100");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "1e5");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "");
    expect(input()).toHaveValue(String(last));
  });

  it("DEPART climb altitude ft 1000..45000", async () => {
    const user = userEvent.setup();
    (finalApproachApi.depart as jest.Mock).mockResolvedValue({ ok: true });
    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL123" />
        <FlightPlanControl />
      </SelectedAircraftProvider>
    );
    const input = () => screen.getByLabelText(/DEPART climb altitude ft/i);
    let last = 3000;
    await typeAndBlur(user, input(), "1000");
    last = 1000;
    await typeAndBlur(user, input(), "999");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /^DEPART$/i })).toBeDisabled();
    await typeAndBlur(user, input(), "45000");
    last = 45000;
    await typeAndBlur(user, input(), "45100");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "1e5");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "");
    expect(input()).toHaveValue(String(last));
  });

  it("spawnTimeSeconds rule accepts 0..MAX_SPAWN_TIME_SECONDS integers", () => {
    const rule = numericFieldRules.spawnTimeSeconds;
    expect(rule).toEqual({
      kind: "integer",
      min: 0,
      max: MAX_SPAWN_TIME_SECONDS,
    });
    expect(rule).not.toHaveProperty("step");
    expect(parseNumericText("0", rule)).toEqual({ ok: true, value: 0 });
    expect(parseNumericText("1", rule)).toEqual({ ok: true, value: 1 });
    expect(parseNumericText(String(MAX_SPAWN_TIME_SECONDS), rule)).toEqual({
      ok: true,
      value: MAX_SPAWN_TIME_SECONDS,
    });
    expect(parseNumericText("-1", rule)).toEqual({
      ok: false,
      reason: "below-min",
    });
    expect(parseNumericText(String(MAX_SPAWN_TIME_SECONDS + 1), rule)).toEqual({
      ok: false,
      reason: "above-max",
    });
    expect(parseNumericText("1.5", rule)).toEqual({
      ok: false,
      reason: "not-integer",
    });
    expect(parseNumericText("1e3", rule)).toEqual({
      ok: false,
      reason: "syntax",
    });
  });

  it("spawn time seconds 0..MAX in SpawnTimeEditor", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [ac, setAc] = useState(aircraft);
      return (
        <SpawnTimeEditor
          aircraft={ac}
          onUpdate={(_callsign, spawnTime) => {
            setAc((prev) => ({ ...prev, spawnTime }));
          }}
        />
      );
    }
    renderWithLocale(<Harness />);
    const input = () =>
      screen.getByLabelText(translate("ja", "fps.spawn.label"));
    let last = 0;
    await expectStandardBounds({
      user,
      input,
      min: 0,
      max: MAX_SPAWN_TIME_SECONDS,
      onCommit: (value) => {
        expect(input()).toHaveValue(String(value));
        last = value;
      },
      onNoCommit: () => {},
      storedDisplay: () => String(last),
    });
  });

  it("crossingAltitudeFt rule accepts 100–45000 on 100 ft steps", () => {
    const rule = numericFieldRules.crossingAltitudeFt;
    expect(rule).toEqual({
      kind: "integer",
      min: 100,
      max: 45000,
      step: 100,
    });
    expect(parseNumericText("100", rule)).toEqual({ ok: true, value: 100 });
    expect(parseNumericText("45000", rule)).toEqual({
      ok: true,
      value: 45000,
    });
    expect(parseNumericText("15000", rule)).toEqual({
      ok: true,
      value: 15000,
    });
    expect(parseNumericText("99", rule)).toEqual({
      ok: false,
      reason: "below-min",
    });
    expect(parseNumericText("0", rule)).toEqual({
      ok: false,
      reason: "below-min",
    });
    expect(parseNumericText("45100", rule)).toEqual({
      ok: false,
      reason: "above-max",
    });
    expect(parseNumericText("3050", rule)).toEqual({
      ok: false,
      reason: "off-step",
    });
    expect(parseNumericText("150.5", rule)).toEqual({
      ok: false,
      reason: "not-integer",
    });
    expect(parseNumericText("1e3", rule)).toEqual({
      ok: false,
      reason: "syntax",
    });
  });

  it("crossing altitude ft 100..45000 in AltitudeConstraintControl", async () => {
    const user = userEvent.setup();
    (flightPlanApi.fetchFlightPlan as jest.Mock).mockResolvedValue({
      callsign: "JAL123",
      navigationMode: "FLIGHT_PLAN",
      hasFlightPlan: true,
      remainingWaypoints: ["GODIN"],
      route: [
        {
          fix: "GODIN",
          latitude: 1,
          longitude: 2,
          constraint: "NONE",
        },
      ],
    });
    render(
      <SelectedAircraftProvider>
        <StateSetter callsign="JAL123" />
        <AltitudeConstraintControl />
      </SelectedAircraftProvider>
    );
    await user.click(
      screen.getByRole("button", { name: /CROSSING ALTITUDE/i })
    );
    await screen.findByTestId("altitude-constraint-form");
    await user.selectOptions(
      screen.getByTestId("altitude-constraint-fix"),
      "0"
    );
    const input = () => screen.getByLabelText("Crossing altitude ft");
    await typeAndBlur(user, input(), "100");
    expect(input()).toHaveValue("100");
    await typeAndBlur(user, input(), "99");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("altitude-constraint-set")).toBeDisabled();
    await typeAndBlur(user, input(), "45000");
    expect(input()).toHaveValue("45000");
    await typeAndBlur(user, input(), "45100");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "3050");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("altitude-constraint-set")).toBeDisabled();
    await typeAndBlur(user, input(), "1e5");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await typeAndBlur(user, input(), "");
    expect(input()).toHaveValue("45000");
  });
});
