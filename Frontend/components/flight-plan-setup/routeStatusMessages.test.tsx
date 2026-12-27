import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import type { ScenarioAircraft } from "@/types/scenario";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import { suggestRoute } from "@/utility/api/ats";
import { AircraftRouteEditor } from "./AircraftRouteEditor";
import { OdGroupSection } from "./OdGroupSection";

jest.mock("@/utility/api/ats");

const suggestRouteMock = jest.mocked(suggestRoute);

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

const atsRoutes = {
  atsLowerRoutes: [
    {
      name: "T09",
      description: "RJTT RJAA",
      points: [{ name: "BOKJO" }, { name: "AOIKU" }],
    } as unknown as Route,
  ],
  rnavRoutes: [],
};

function renderEditor() {
  const onSuggestStatus = jest.fn();
  renderWithLocale(
    <AircraftRouteEditor
      aircraft={aircraft}
      atsRoutes={atsRoutes}
      fixSources={{
        waypoints: ["AOIKU", "KOITO"].map((name) => ({
          name,
          type: "waypoint",
          latitude: 35,
          longitude: 140,
        })),
        radioNavAids: [],
      }}
      onApplyRoute={jest.fn()}
      onSuggestStatus={onSuggestStatus}
    />
  );
  return onSuggestStatus;
}

function renderGroup() {
  const onSuggestStatus = jest.fn();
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
      onSuggestStatus={onSuggestStatus}
      atsRoutes={atsRoutes}
      routeByOd={new Map()}
      onRouteChange={jest.fn()}
    />
  );
  expect(
    screen.getByRole("button", { name: /RJTT → RJAA\s*1 機/ })
  ).toBeInTheDocument();
  return onSuggestStatus;
}

describe.each([
  {
    target: "AircraftRouteEditor",
    setup: renderEditor,
    suggestButton: "もう一度提案",
    suggested: {
      error: false,
      lines: [
        {
          key: "fps.route.suggested",
          vars: { callsign: "JAL101", count: 2 },
        },
      ],
    },
    applied: {
      error: false,
      lines: [
        {
          key: "fps.route.appliedAts",
          vars: { callsign: "JAL101", count: 2 },
        },
      ],
    },
  },
  {
    target: "OdGroupSection",
    setup: renderGroup,
    suggestButton: "経路を提案",
    suggested: {
      error: false,
      lines: [
        {
          key: "fps.od.suggestedAll",
          vars: { count: 1, waypoints: 2 },
        },
      ],
    },
    applied: {
      error: false,
      lines: [
        {
          key: "fps.od.appliedAts",
          vars: { count: 1, waypoints: 2 },
        },
      ],
    },
  },
])(
  "$target status messages",
  ({ setup, suggestButton, suggested, applied }) => {
    beforeEach(() => {
      localStorage.clear();
      suggestRouteMock.mockReset();
    });

    it("announces an applied ATS route", async () => {
      const user = userEvent.setup();
      const onSuggestStatus = setup();
      expect(screen.getByText("経路を選択（1 件表示）:")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /^T09/ }));
      expect(onSuggestStatus).toHaveBeenLastCalledWith(applied);
    });

    it.each([
      [{ waypoints: ["BOKJO", "AOIKU"] }, suggested],
      [
        { waypoints: [] },
        {
          error: false,
          lines: [{ key: "fps.route.noRouteForOd" }],
        },
      ],
      [
        { error: "HTTP 500" },
        {
          error: true,
          lines: [
            { key: "fps.status.errorDetail", vars: { detail: "HTTP 500" } },
          ],
        },
      ],
    ])(
      "maps suggestion result %j to a typed status",
      async (result, status) => {
        const user = userEvent.setup();
        suggestRouteMock.mockResolvedValue(result);
        const onSuggestStatus = setup();
        await user.click(screen.getByRole("button", { name: suggestButton }));
        await waitFor(() => {
          expect(onSuggestStatus).toHaveBeenLastCalledWith(status);
        });
      }
    );
  }
);

describe("AircraftRouteEditor fix entry messages", () => {
  it.each([
    [
      "aoiku",
      {
        error: false,
        lines: [
          {
            key: "fps.route.addedFix",
            vars: { fix: "AOIKU", callsign: "JAL101" },
          },
        ],
      },
    ],
    [
      "koito",
      {
        error: false,
        lines: [
          {
            key: "fps.status.fixAlreadyOnRoute",
            vars: { fix: "KOITO" },
          },
        ],
      },
    ],
  ])("reports adding %s", async (typed, status) => {
    const user = userEvent.setup();
    const onSuggestStatus = renderEditor();
    await user.type(
      screen.getByPlaceholderText("KOI と入力して Enter"),
      `${typed}{Enter}`
    );
    expect(onSuggestStatus).toHaveBeenLastCalledWith(status);
  });
});
