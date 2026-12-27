import { useState } from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { OdGroupSection } from "./OdGroupSection";
import type { ScenarioAircraft } from "@/types/scenario";
import { expectNothingCommitted } from "@/test-utils/commit";

const STORED_ALT = 35000;
const REJECTED_ALT = 3050;

type GroupRoute = {
  waypoints: string[];
  cruiseAltitude: number;
  cruiseSpeed: number;
};

const aircraft: ScenarioAircraft[] = [
  {
    flightPlan: {
      callsign: "JAL101",
      departureAirport: "RJTT",
      arrivalAirport: "RJAA",
      cruiseAltitude: STORED_ALT,
      cruiseSpeed: 450,
      route: [{ fix: "KOITO", action: "CONTINUE" }],
    },
    initialPosition: {
      latitude: 35.5,
      longitude: 139.7,
      altitude: STORED_ALT,
      heading: 90,
      groundSpeed: 450,
      verticalSpeed: 0,
    },
  },
];

const KEY = "RJTT→RJAA";
const OTHER_KEY_ORIGIN = "RJCC";
const OTHER_KEY_DEST = "RJTT";

function initialMap(
  route: GroupRoute = {
    waypoints: ["KOITO"],
    cruiseAltitude: STORED_ALT,
    cruiseSpeed: 450,
  }
): Map<string, GroupRoute> {
  return new Map([[KEY, route]]);
}

function renderGroup(
  routeByOd: Map<string, GroupRoute>,
  onRouteChange = jest.fn()
) {
  renderWithLocale(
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

/** Mirrors page.tsx: onRouteChange rebuilds routeByOd. */
function StatefulOdGroup({
  initialRouteByOd,
  onRouteChange,
  origin = "RJTT",
  destination = "RJAA",
}: {
  initialRouteByOd: Map<string, GroupRoute>;
  onRouteChange: jest.Mock;
  origin?: string;
  destination?: string;
}) {
  const [routeByOd, setRouteByOd] = useState(initialRouteByOd);
  return (
    <OdGroupSection
      origin={origin}
      destination={destination}
      aircraft={aircraft}
      routesDiverge={false}
      expanded
      onToggleExpanded={jest.fn()}
      selectedCallsign={null}
      onSelectAircraft={jest.fn()}
      atsRoutes={{ atsLowerRoutes: [], rnavRoutes: [] }}
      routeByOd={routeByOd}
      onRouteChange={(changedKey, route) => {
        onRouteChange(changedKey, route);
        setRouteByOd((prev) => {
          const next = new Map(prev);
          next.set(changedKey, route);
          return next;
        });
      }}
    />
  );
}

function SwitchableOdGroup({ onRouteChange }: { onRouteChange: jest.Mock }) {
  const [od, setOd] = useState({ origin: "RJTT", destination: "RJAA" });
  const [routeByOd] = useState(
    () =>
      new Map([
        [
          KEY,
          {
            waypoints: ["KOITO"],
            cruiseAltitude: STORED_ALT,
            cruiseSpeed: 450,
          },
        ],
        [
          `${OTHER_KEY_ORIGIN}→${OTHER_KEY_DEST}`,
          {
            waypoints: ["SPENS"],
            cruiseAltitude: 32000,
            cruiseSpeed: 430,
          },
        ],
      ])
  );
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          setOd({ origin: OTHER_KEY_ORIGIN, destination: OTHER_KEY_DEST })
        }
      >
        Switch group
      </button>
      <OdGroupSection
        origin={od.origin}
        destination={od.destination}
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
    </div>
  );
}

/** External routeByOd updates for the same O/D key (mirrors parent rebuild). */
function ControllableOdGroup({
  initialRouteByOd,
  onRouteChange,
}: {
  initialRouteByOd: Map<string, GroupRoute>;
  onRouteChange: jest.Mock;
}) {
  const [routeByOd, setRouteByOd] = useState(initialRouteByOd);
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          setRouteByOd(
            new Map([
              [
                KEY,
                {
                  waypoints: ["KOITO"],
                  cruiseAltitude: 37000,
                  cruiseSpeed: 480,
                },
              ],
            ])
          )
        }
      >
        Push saved 37000/480
      </button>
      <button
        type="button"
        onClick={() =>
          setRouteByOd(
            new Map([
              [
                KEY,
                {
                  waypoints: ["KOITO"],
                  cruiseAltitude: REJECTED_ALT,
                  cruiseSpeed: 450,
                },
              ],
            ])
          )
        }
      >
        Push saved 3050
      </button>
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
        onRouteChange={(changedKey, route) => {
          onRouteChange(changedKey, route);
          setRouteByOd((prev) => {
            const next = new Map(prev);
            next.set(changedKey, route);
            return next;
          });
        }}
      />
    </div>
  );
}

describe("OdGroupSection cruise altitude 100 ft step", () => {
  it("accepts a 100 ft multiple and applies it to the group", async () => {
    const user = userEvent.setup();
    const onRouteChange = renderGroup(initialMap());

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    expect(alt).toHaveAttribute("type", "text");
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: 32000,
      cruiseSpeed: 450,
    });
  });

  it("rejects an off-step cruise such as 3050 without saving", async () => {
    const user = userEvent.setup();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    const onRouteChange = renderGroup(initialMap());

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    expect(alt).toHaveAttribute("inputmode", "numeric");
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expectNothingCommitted(onRouteChange);
    expect(alt).toHaveValue(String(REJECTED_ALT));
  });

  it("T5: altitude-only rejected Apply commits nothing and keeps the draft", async () => {
    const user = userEvent.setup();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    const onRouteChange = jest.fn();
    renderWithLocale(
      <StatefulOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expectNothingCommitted(onRouteChange);
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("T4: partial Apply saves speed with stored altitude and keeps rejected draft after routeByOd update", async () => {
    const user = userEvent.setup();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    const onRouteChange = jest.fn();
    renderWithLocale(
      <StatefulOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expectNothingCommitted(onRouteChange);

    const spd = screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"));
    await user.clear(spd);
    await user.type(spd, "460");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: STORED_ALT,
      cruiseSpeed: 460,
    });
    expect(onRouteChange).not.toHaveBeenCalledWith(
      KEY,
      expect.objectContaining({ cruiseAltitude: REJECTED_ALT })
    );
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
  });

  it("T4b: rejected -100 partial Apply keeps the draft and message after routeByOd update", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    renderWithLocale(
      <StatefulOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, "-100");
    await user.tab();
    const spd = screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"));
    await user.clear(spd);
    await user.type(spd, "460");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: STORED_ALT,
      cruiseSpeed: 460,
    });
    expect(alt).toHaveValue("-100");
    const belowMinAlert = screen.getByRole("alert");
    expect(belowMinAlert).toHaveTextContent(/100/);
    expect(belowMinAlert).toHaveTextContent(/45000/);
    expect(belowMinAlert).not.toHaveTextContent(
      /Altitude must be a multiple of 100 ft/i
    );
  });

  it("T6a: clears group cruise altitude error when the field is edited", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    renderWithLocale(
      <StatefulOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.type(alt, "1");
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("T6b: clears group cruise altitude error when the O/D group switches", async () => {
    const user = userEvent.setup();
    renderWithLocale(<SwitchableOdGroup onRouteChange={jest.fn()} />);

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Switch group" }));
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"))
    ).toHaveValue("32000");
  });

  it("T6c: clears group cruise altitude error after a successful Apply", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    renderWithLocale(
      <StatefulOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    await user.clear(alt);
    await user.type(alt, "32000");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(onRouteChange).toHaveBeenCalledWith(
      KEY,
      expect.objectContaining({ cruiseAltitude: 32000 })
    );
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("T6c-success-clear: Apply of draft matching stored off-step clears error without typing", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    expect(STORED_ALT).not.toBe(REJECTED_ALT);
    renderWithLocale(
      <ControllableOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();
    expectNothingCommitted(onRouteChange);

    // Stored becomes the same off-step draft; rejected flag keeps the error.
    await user.click(screen.getByRole("button", { name: "Push saved 3050" }));
    expect(alt).toHaveValue(String(REJECTED_ALT));
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    // Draft === stored → not rejected; success path must clear the error.
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("syncs group altitude and speed from new saved routeByOd when not rejected", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    expect(STORED_ALT).not.toBe(37000);
    renderWithLocale(
      <ControllableOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"))
    ).toHaveValue("37000");
    expect(
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"))
    ).toHaveValue("480");

    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: 37000,
      cruiseSpeed: 480,
    });
  });

  it("keeps rejected group draft after new saved routeByOd but Apply sends stored values", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    expect(REJECTED_ALT).not.toBe(37000);
    renderWithLocale(
      <ControllableOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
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
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"))
    ).toHaveValue("480");

    const spd = screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"));
    await user.clear(spd);
    await user.type(spd, "490");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: 37000,
      cruiseSpeed: 490,
    });
    expect(alt).toHaveValue(String(REJECTED_ALT));
  });

  it("clears rejected flag on edit so a later saved routeByOd syncs altitude", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    renderWithLocale(
      <ControllableOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.getByText(/Altitude must be a multiple of 100 ft/i)
    ).toBeInTheDocument();

    fireEvent.change(alt, { target: { value: "30501" } });
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(alt).toHaveValue("37000");
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });

  it("clears rejected flag on successful Apply so a later saved routeByOd syncs altitude", async () => {
    const user = userEvent.setup();
    const onRouteChange = jest.fn();
    renderWithLocale(
      <ControllableOdGroup
        initialRouteByOd={initialMap()}
        onRouteChange={onRouteChange}
      />
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    await user.clear(alt);
    await user.type(alt, String(REJECTED_ALT));
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    await user.clear(alt);
    await user.type(alt, "32000");
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Push saved 37000/480" })
    );
    expect(alt).toHaveValue("37000");
    expect(
      screen.getByLabelText(translate("ja", "fps.od.groupCruiseSpd"))
    ).toHaveValue("480");
  });

  it("keeps an untouched fractional cruise altitude on apply (M3 / T7)", async () => {
    const user = userEvent.setup();
    const onRouteChange = renderGroup(
      initialMap({
        waypoints: ["KOITO"],
        cruiseAltitude: 31000.4,
        cruiseSpeed: 450,
      })
    );

    const alt = screen.getByLabelText(translate("ja", "fps.od.groupCruiseAlt"));
    expect(alt).toHaveValue("31000.4");
    expect(31000.4).not.toBe(31000);
    await user.click(
      screen.getByRole("button", {
        name: translate("ja", "fps.od.applyAll", { count: aircraft.length }),
      })
    );

    expect(onRouteChange).toHaveBeenCalledWith(KEY, {
      waypoints: ["KOITO"],
      cruiseAltitude: 31000.4,
      cruiseSpeed: 450,
    });
    expect(
      screen.queryByText(/Altitude must be a multiple of 100 ft/i)
    ).not.toBeInTheDocument();
  });
});
