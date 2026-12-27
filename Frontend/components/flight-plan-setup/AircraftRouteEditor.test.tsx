import { useState } from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import {
  AircraftRouteEditor,
  type AircraftRouteDef,
} from "./AircraftRouteEditor";
import type { ScenarioAircraft } from "@/types/scenario";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";

const STORED_ALT = 31000;
const REJECTED_ALT = 3050;

const baseAircraft: ScenarioAircraft = {
  flightPlan: {
    callsign: "JAL101",
    departureAirport: "RJTT",
    arrivalAirport: "RJAA",
    cruiseAltitude: STORED_ALT,
    cruiseSpeed: 450,
    route: [
      { fix: "KOITO", action: "CONTINUE" },
      { fix: "BOKJO", action: "CONTINUE" },
    ],
  },
  initialPosition: {
    latitude: 35.5,
    longitude: 139.7,
    altitude: STORED_ALT,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

const otherAircraft: ScenarioAircraft = {
  ...baseAircraft,
  flightPlan: {
    ...baseAircraft.flightPlan,
    callsign: "ANA202",
    cruiseAltitude: 35000,
    cruiseSpeed: 470,
    route: [{ fix: "AOIKU", action: "CONTINUE" }],
  },
};

function applyRouteToAircraft(
  current: ScenarioAircraft,
  route: AircraftRouteDef
): ScenarioAircraft {
  return {
    ...current,
    flightPlan: {
      ...current.flightPlan,
      cruiseAltitude: route.cruiseAltitude,
      cruiseSpeed: route.cruiseSpeed,
      route: route.waypoints.map((fix) => ({
        fix,
        action: "CONTINUE" as const,
      })),
    },
  };
}

/** Mirrors page.tsx: onApplyRoute rebuilds the selected aircraft prop. */
function StatefulAircraftRouteEditor({
  initial,
  onApplyRoute,
}: {
  initial: ScenarioAircraft;
  onApplyRoute: jest.Mock;
}) {
  const [aircraft, setAircraft] = useState(initial);
  return (
    <AircraftRouteEditor
      aircraft={aircraft}
      atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
      fixSources={{
        waypoints: [
          {
            name: "AOIKU",
            type: "waypoint",
            latitude: 35,
            longitude: 140,
          },
        ],
        radioNavAids: [],
      }}
      onApplyRoute={(route, options) => {
        onApplyRoute(route, options);
        setAircraft((prev) => applyRouteToAircraft(prev, route));
      }}
    />
  );
}

function SwitchableAircraftRouteEditor({
  first,
  second,
  onApplyRoute,
}: {
  first: ScenarioAircraft;
  second: ScenarioAircraft;
  onApplyRoute: jest.Mock;
}) {
  const [aircraft, setAircraft] = useState<ScenarioAircraft | null>(first);
  return (
    <div>
      <button type="button" onClick={() => setAircraft(second)}>
        Select other
      </button>
      <button type="button" onClick={() => setAircraft(first)}>
        Select first
      </button>
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    </div>
  );
}

/** External saved-value updates (group Apply / re-import) for the same callsign. */
function ControllableAircraftRouteEditor({
  initial,
  onApplyRoute,
}: {
  initial: ScenarioAircraft;
  onApplyRoute: jest.Mock;
}) {
  const [aircraft, setAircraft] = useState(initial);
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          setAircraft((prev) => ({
            ...prev,
            flightPlan: {
              ...prev.flightPlan,
              cruiseAltitude: 37000,
              cruiseSpeed: 480,
            },
          }))
        }
      >
        Push saved 37000/480
      </button>
      <AircraftRouteEditor
        aircraft={aircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={(route, options) => {
          onApplyRoute(route, options);
          setAircraft((prev) => applyRouteToAircraft(prev, route));
        }}
      />
    </div>
  );
}

describe("AircraftRouteEditor", () => {
  it("shows cruise altitude as whole feet when the plan has float noise", () => {
    const noisy: ScenarioAircraft = {
      ...baseAircraft,
      flightPlan: {
        ...baseAircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={jest.fn()}
      />
    );
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    ).toHaveValue("31000");
  });

  it("does not save when cruise altitude is blurred without an edit", async () => {
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...baseAircraft,
      flightPlan: {
        ...baseAircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await blurUntouched(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    );
    expectNothingCommitted(onApplyRoute);
  });

  it("keeps the original cruise altitude when only cruise speed is edited", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...baseAircraft,
      flightPlan: {
        ...baseAircraft.flightPlan,
        cruiseAltitude: 30999.6,
        cruiseSpeed: 450,
      },
    };
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.clear(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseSpd"),
      })
    );
    await user.type(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseSpd"),
      }),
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
      ...baseAircraft,
      flightPlan: {
        ...baseAircraft.flightPlan,
        cruiseAltitude: 30999.6,
      },
    };
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    expect(alt).toHaveAttribute("type", "text");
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
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={baseAircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    expect(alt).toHaveAttribute("inputmode", "numeric");
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expectNothingCommitted(onApplyRoute);
    expect(alt).toHaveValue(String(REJECTED_ALT));
  });

  it("T1: keeps rejected 3050 and alert after a speed save with parent re-render", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    renderWithLocale(
      <StatefulAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expectNothingCommitted(onApplyRoute);

    const spd = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseSpd"),
    });
    await user.clear(spd);
    await user.type(spd, "460");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 460,
      },
      undefined
    );
    expect(onApplyRoute).not.toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: REJECTED_ALT }),
      expect.anything()
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("T2: keeps rejected 3050 and alert after a route reorder with parent re-render", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    renderWithLocale(
      <StatefulAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    onApplyRoute.mockClear();

    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.fixList.moveLater", { fix: "KOITO" }),
      })
    );
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 450,
      },
      undefined
    );
    expect(onApplyRoute).not.toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: REJECTED_ALT }),
      expect.anything()
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("T2b: keeps rejected 3050 and alert after appending a fix with parent re-render", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    renderWithLocale(
      <StatefulAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    onApplyRoute.mockClear();

    const fixInput = screen.getByPlaceholderText(
      translate("ja", "fps.route.fixPlaceholder")
    );
    await user.type(fixInput, "AOIKU");
    await user.click(screen.getByRole("button", { name: "AOIKU" }));
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO", "AOIKU"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 450,
      },
      undefined
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("T3: rejects cruise -100 with a range message and does not save", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <StatefulAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, "-100");
    await user.tab();
    const belowMinAlert = screen.getByRole("alert");
    expect(belowMinAlert).toHaveTextContent(/100/);
    expect(belowMinAlert).toHaveTextContent(/45000/);
    expect(belowMinAlert).not.toHaveTextContent(
      /Altitude must be a multiple of 100 ft/i
    );
    expect(alt).toHaveValue("-100");
    expectNothingCommitted(onApplyRoute);

    const spd = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseSpd"),
    });
    await user.clear(spd);
    await user.type(spd, "460");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO", "BOKJO"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 460,
      },
      undefined
    );
    expect(alt).toHaveValue("-100");
    expect(screen.getByRole("alert")).toHaveTextContent(/100/);
    expect(screen.getByRole("alert")).not.toHaveTextContent(
      /Altitude must be a multiple of 100 ft/i
    );
  });

  it("rejects cruise 0 with a range message and does not save", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={baseAircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, "0");
    await user.tab();
    const zeroAlert = screen.getByRole("alert");
    expect(zeroAlert).toHaveTextContent(/100/);
    expect(zeroAlert).toHaveTextContent(/45000/);
    expect(zeroAlert).not.toHaveTextContent(
      /Altitude must be a multiple of 100 ft/i
    );
    expect(alt).toHaveValue("0");
    expectNothingCommitted(onApplyRoute);
  });

  it("syncs altitude and speed from new saved props when not rejected, then route save sends them", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    expect(STORED_ALT).not.toBe(37000);
    expect(450).not.toBe(480);
    renderWithLocale(
      <ControllableAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    ).toHaveValue("37000");
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseSpd"),
      })
    ).toHaveValue("480");

    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.fixList.moveLater", { fix: "KOITO" }),
      })
    );
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: 37000,
        cruiseSpeed: 480,
      },
      undefined
    );
  });

  it("keeps rejected 3050 after new saved props but route save sends the new stored altitude and speed", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    expect(STORED_ALT).not.toBe(37000);
    expect(REJECTED_ALT).not.toBe(37000);
    renderWithLocale(
      <ControllableAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseSpd"),
      })
    ).toHaveValue("480");

    onApplyRoute.mockClear();
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.fixList.moveLater", { fix: "KOITO" }),
      })
    );
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: 37000,
        cruiseSpeed: 480,
      },
      undefined
    );
    expect(onApplyRoute).not.toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: REJECTED_ALT }),
      expect.anything()
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
  });

  it("clears rejected flag on edit so a later saved prop syncs altitude", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <ControllableAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    // onChange clears the rejected flag; fireEvent.click avoids blur-reject before sync.
    fireEvent.change(alt, { target: { value: "30501" } });
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(alt).toHaveValue("37000");
  });

  it("clears rejected flag on successful altitude save so a later saved prop syncs", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <ControllableAircraftRouteEditor
        initial={baseAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: 32000 }),
      undefined
    );

    await user.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(alt).toHaveValue("37000");
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseSpd"),
      })
    ).toHaveValue("480");
  });

  it("T6: clears cruise altitude error on edit, aircraft switch, and success", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <SwitchableAircraftRouteEditor
        first={baseAircraft}
        second={otherAircraft}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.type(alt, "1");
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();

    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Select other" }));
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    ).toHaveValue("35000");

    await user.click(screen.getByRole("button", { name: "Select first" }));
    const altAgain = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    await user.clear(altAgain);
    await user.type(altAgain, String(REJECTED_ALT));
    await user.tab();
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.clear(altAgain);
    await user.type(altAgain, "32000");
    await user.tab();
    expect(onApplyRoute).toHaveBeenCalledWith(
      expect.objectContaining({ cruiseAltitude: 32000 }),
      undefined
    );
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("keeps an untouched fractional cruise altitude without saving (M3 / T7)", async () => {
    const onApplyRoute = jest.fn();
    const noisy: ScenarioAircraft = {
      ...baseAircraft,
      flightPlan: {
        ...baseAircraft.flightPlan,
        cruiseAltitude: 31000.4,
      },
    };
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={noisy}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    const alt = screen.getByRole("textbox", {
      name: translate("ja", "fps.route.cruiseAlt"),
    });
    expect(alt).toHaveValue("31000");
    expect(31000).not.toBe(31000.4);
    await blurUntouched(alt);
    expectNothingCommitted(onApplyRoute);
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("reorders a fix without a separate apply step", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={baseAircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    expect(
      screen.queryByRole("button", { name: /apply waypoint|適用/i })
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.fixList.moveLater", { fix: "KOITO" }),
      })
    );
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["BOKJO", "KOITO"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 450,
      },
      undefined
    );
  });

  it("restores the stored cruise altitude when the field is left empty (abort)", async () => {
    const user = userEvent.setup();
    const onApplyRoute = jest.fn();
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={baseAircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.clear(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    );
    expectNothingCommitted(onApplyRoute);
    await user.tab();
    expectNothingCommitted(onApplyRoute);
    expect(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    ).toHaveValue(String(STORED_ALT));
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();

    await user.clear(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      })
    );
    await user.type(
      screen.getByRole("textbox", {
        name: translate("ja", "fps.route.cruiseAlt"),
      }),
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
    renderWithLocale(
      <AircraftRouteEditor
        aircraft={baseAircraft}
        atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
        fixSources={{ waypoints: [], radioNavAids: [] }}
        onApplyRoute={onApplyRoute}
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.fixList.removeAria", { fix: "BOKJO" }),
      })
    );
    expect(onApplyRoute).toHaveBeenCalledWith(
      {
        waypoints: ["KOITO"],
        cruiseAltitude: STORED_ALT,
        cruiseSpeed: 450,
      },
      undefined
    );
  });
});
