"use client";

import React, { useEffect, useRef, useState } from "react";
import { AtsRouteSearch } from "./AtsRouteSearch";
import { suggestRoute } from "@/utility/api/ats";
import type { ScenarioAircraft } from "@/types/scenario";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import {
  ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  ATC_ALTITUDE_STEP_FT,
  isAtcAltitudeMultipleOf100,
} from "@/utility/display/atcAltitudeStep";

interface OdGroupSectionProps {
  origin: string;
  destination: string;
  aircraft: ScenarioAircraft[];
  /** True when not all aircraft in this O/D share the same route / cruise. */
  routesDiverge: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  selectedCallsign: string | null;
  onSelectAircraft: (a: ScenarioAircraft) => void;
  onSuggestStatus?: (status: string | null) => void;
  atsRoutes: { atsLowerRoutes: Route[]; rnavRoutes: Route[] };
  routeByOd: Map<
    string,
    { waypoints: string[]; cruiseAltitude: number; cruiseSpeed: number }
  >;
  onRouteChange: (
    key: string,
    route: { waypoints: string[]; cruiseAltitude: number; cruiseSpeed: number }
  ) => void;
}

export function OdGroupSection({
  origin,
  destination,
  aircraft,
  routesDiverge,
  expanded,
  onToggleExpanded,
  selectedCallsign,
  onSelectAircraft,
  onSuggestStatus,
  atsRoutes,
  routeByOd,
  onRouteChange,
}: OdGroupSectionProps) {
  const [suggesting, setSuggesting] = useState(false);
  const key = `${origin}→${destination}`;
  const current = routeByOd.get(key) ?? {
    waypoints: [],
    cruiseAltitude: 35000,
    cruiseSpeed: 450,
  };
  const [waypointsText, setWaypointsText] = useState(
    current.waypoints.join(", ")
  );
  const [cruiseAlt, setCruiseAlt] = useState(current.cruiseAltitude);
  const [cruiseSpd, setCruiseSpd] = useState(current.cruiseSpeed);
  const [cruiseAltError, setCruiseAltError] = useState<string | null>(null);
  // Survives routeByOd prop updates after a partial apply so the rejected
  // altitude draft is not wiped when the parent rebuilds the map.
  const cruiseAltDraftRejectedRef = useRef(false);
  const prevKeyRef = useRef(key);

  useEffect(() => {
    const c = routeByOd.get(key) ?? {
      waypoints: [],
      cruiseAltitude: 35000,
      cruiseSpeed: 450,
    };
    const keyChanged = prevKeyRef.current !== key;
    prevKeyRef.current = key;
    if (keyChanged) {
      cruiseAltDraftRejectedRef.current = false;
      setWaypointsText(c.waypoints.join(", "));
      setCruiseAlt(c.cruiseAltitude);
      setCruiseSpd(c.cruiseSpeed);
      setCruiseAltError(null);
      return;
    }
    setWaypointsText(c.waypoints.join(", "));
    setCruiseSpd(c.cruiseSpeed);
    if (!cruiseAltDraftRejectedRef.current) {
      setCruiseAlt(c.cruiseAltitude);
    }
  }, [routeByOd, key]);

  const resolveGroupCruiseAltitude = (): {
    altitude: number;
    rejected: boolean;
  } => {
    if (cruiseAlt === current.cruiseAltitude) {
      return { altitude: cruiseAlt, rejected: false };
    }
    if (!isAtcAltitudeMultipleOf100(cruiseAlt)) {
      return { altitude: current.cruiseAltitude, rejected: true };
    }
    return { altitude: cruiseAlt, rejected: false };
  };

  const applyResolvedCruise = (
    waypoints: string[],
    options?: { announce?: string }
  ) => {
    const { altitude, rejected } = resolveGroupCruiseAltitude();
    if (rejected) {
      setCruiseAltError(ATC_ALTITUDE_STEP_ERROR_MESSAGE);
      cruiseAltDraftRejectedRef.current = true;
    } else {
      setCruiseAltError(null);
      cruiseAltDraftRejectedRef.current = false;
      setCruiseAlt(altitude);
    }
    const sameWaypoints =
      waypoints.length === current.waypoints.length &&
      waypoints.every((wp, i) => wp === current.waypoints[i]);
    if (rejected && sameWaypoints && cruiseSpd === current.cruiseSpeed) {
      return;
    }
    onRouteChange(key, {
      waypoints,
      cruiseAltitude: altitude,
      cruiseSpeed: cruiseSpd,
    });
    if (options?.announce) {
      onSuggestStatus?.(options.announce);
    }
  };

  const applyToGroup = () => {
    const wps = waypointsText
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    applyResolvedCruise(wps);
  };

  const handleAtsSelect = (waypoints: string[]) => {
    setWaypointsText(waypoints.join(", "));
    applyResolvedCruise(waypoints, {
      announce: `Applied ATS to all ${aircraft.length} in group (${waypoints.length} waypoints)`,
    });
  };

  const handleSuggestRoute = async () => {
    setSuggesting(true);
    onSuggestStatus?.(null);
    const result = await suggestRoute(origin, destination);
    setSuggesting(false);
    if ("waypoints" in result && result.waypoints.length > 0) {
      setWaypointsText(result.waypoints.join(", "));
      applyResolvedCruise(result.waypoints, {
        announce: `Suggested route for all ${aircraft.length} in group (${result.waypoints.length} waypoints)`,
      });
    } else {
      onSuggestStatus?.(
        "error" in result
          ? `Error: ${result.error}`
          : "No route found for this O/D"
      );
    }
  };

  return (
    <div className="border border-atc-border rounded-lg bg-atc-surface overflow-hidden">
      <button
        type="button"
        onClick={onToggleExpanded}
        className="w-full px-4 py-2 flex items-center justify-between text-left
                   bg-atc-surface-elevated hover:bg-atc-surface"
      >
        <span className="font-mono text-sm text-atc-text">
          {origin} → {destination}
        </span>
        <span className="text-xs text-atc-text-muted">
          {aircraft.length} aircraft
        </span>
      </button>
      {expanded && (
        <div className="p-4 space-y-3 border-t border-atc-border">
          {routesDiverge && (
            <p className="text-xs text-atc-warning border border-atc-warning/40 rounded px-2 py-1.5 bg-atc-warning/10">
              Aircraft in this group do not all share the same route. Fields
              below follow the first flight in the template order. Prefer
              &quot;Route — callsign&quot; above for per-aircraft edits.
            </p>
          )}
          <p className="text-xs text-atc-text-muted flex flex-wrap gap-x-1 gap-y-0.5">
            {aircraft.map((a, i) => {
              const cs = a.flightPlan.callsign;
              const isSelected = selectedCallsign === cs;
              return (
                <React.Fragment key={cs}>
                  {i > 0 && ", "}
                  <button
                    type="button"
                    onClick={() => onSelectAircraft(a)}
                    className={`font-mono hover:underline ${
                      isSelected ? "text-atc-accent font-bold" : ""
                    }`}
                  >
                    {cs}
                  </button>
                </React.Fragment>
              );
            })}
          </p>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <button
                type="button"
                onClick={() => {
                  void handleSuggestRoute();
                }}
                disabled={suggesting}
                className="px-3 py-1.5 text-xs font-bold bg-atc-accent text-white rounded
                           hover:opacity-90 disabled:opacity-50"
              >
                {suggesting ? "..." : "Suggest route"}
              </button>
              <span className="text-xs text-atc-text-muted font-medium">—</span>
              <span className="text-xs text-atc-text-muted">
                or choose from ATS routes:
              </span>
            </div>
            <AtsRouteSearch
              originIcao={origin}
              destinationIcao={destination}
              atsRoutes={atsRoutes}
              onSelect={handleAtsSelect}
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={waypointsText}
              onChange={(e) => setWaypointsText(e.target.value)}
              placeholder="KOITO, BOKJO, AOIKU"
              className="flex-1 px-3 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                         text-atc-text font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent"
            />
            <input
              // eslint-disable-next-line no-restricted-syntax -- Group cruise altitude: 100 ft step and arrow keys; rejected drafts are pinned in OdGroupSection.test.tsx
              type="number"
              step={ATC_ALTITUDE_STEP_FT}
              min={0}
              value={cruiseAlt}
              onChange={(e) => {
                setCruiseAltError(null);
                cruiseAltDraftRejectedRef.current = false;
                setCruiseAlt(Number(e.target.value));
              }}
              className="w-20 px-2 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                         text-atc-text"
              title="Cruise altitude (ft)"
              aria-label="Group cruise altitude (ft)"
            />
            <input
              // eslint-disable-next-line no-restricted-syntax -- legacy: Number() on change, not range-validated; migrate to text input + parser later
              type="number"
              value={cruiseSpd}
              onChange={(e) => setCruiseSpd(Number(e.target.value))}
              className="w-20 px-2 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                         text-atc-text"
              title="Cruise speed (kts)"
              aria-label="Group cruise speed (kts)"
            />
          </div>
          {cruiseAltError && (
            <p className="text-xs text-atc-danger font-mono" role="alert">
              {cruiseAltError}
            </p>
          )}
          <div className="space-y-1">
            <button
              type="button"
              onClick={applyToGroup}
              className="px-3 py-1.5 text-xs font-bold bg-atc-accent text-white rounded
                         hover:opacity-90"
            >
              Apply same route to all {aircraft.length} aircraft
            </button>
            <p className="text-xs text-atc-text-muted">
              Overwrites every flight with this O/D. Suggest route and ATS apply
              to the whole group immediately; use the button after manual text
              edits only.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
