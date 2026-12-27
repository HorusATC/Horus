"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLocale } from "@/context/localeContext";
import {
  errorStatus,
  infoStatus,
  type SetupStatus,
  type StatusMessage,
} from "@/utility/flightPlanSetup/setupStatus";
import { AtsRouteSearch } from "./AtsRouteSearch";
import { suggestRoute } from "@/utility/api/ats";
import type { ScenarioAircraft } from "@/types/scenario";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import { ATC_ALTITUDE_STEP_ERROR_MESSAGE } from "@/utility/display/atcAltitudeStep";
import {
  NumericTextInput,
  type NumericTextInputHandle,
} from "@/components/NumericTextInput";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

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
  onSuggestStatus?: (status: SetupStatus | null) => void;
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

const cruiseAltitudeMessages = {
  syntax: ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  "not-integer": ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  "off-step": ATC_ALTITUDE_STEP_ERROR_MESSAGE,
};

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
  const { t } = useLocale();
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
  const [pendingAlt, setPendingAlt] = useState<number | undefined>(undefined);
  const [pendingSpd, setPendingSpd] = useState<number | undefined>(undefined);
  const [altInvalid, setAltInvalid] = useState(false);
  const [spdInvalid, setSpdInvalid] = useState(false);
  const altInputRef = useRef<NumericTextInputHandle>(null);
  const spdInputRef = useRef<NumericTextInputHandle>(null);
  const prevKeyRef = useRef(key);

  useEffect(() => {
    const c = routeByOd.get(key) ?? {
      waypoints: [],
      cruiseAltitude: 35000,
      cruiseSpeed: 450,
    };
    const keyChanged = prevKeyRef.current !== key;
    prevKeyRef.current = key;
    setWaypointsText(c.waypoints.join(", "));
    setPendingAlt(undefined);
    setPendingSpd(undefined);
    if (keyChanged) {
      setAltInvalid(false);
      setSpdInvalid(false);
    }
  }, [routeByOd, key]);

  const cruiseAlt = pendingAlt ?? current.cruiseAltitude;
  const cruiseSpd = pendingSpd ?? current.cruiseSpeed;

  const applyResolvedCruise = (
    waypoints: string[],
    options?: { announce?: StatusMessage; skipFlush?: boolean }
  ) => {
    const altFlush = options?.skipFlush
      ? { kind: "unchanged" as const }
      : (altInputRef.current?.flush() ?? { kind: "unchanged" as const });
    const spdFlush = options?.skipFlush
      ? { kind: "unchanged" as const }
      : (spdInputRef.current?.flush() ?? { kind: "unchanged" as const });

    let nextPendingAlt = pendingAlt;
    let nextPendingSpd = pendingSpd;
    let nextAltInvalid = altInvalid;
    let nextSpdInvalid = spdInvalid;

    if (altFlush.kind === "committed") {
      nextPendingAlt = altFlush.value;
      nextAltInvalid = false;
      setPendingAlt(altFlush.value);
      setAltInvalid(false);
    } else if (altFlush.kind === "invalid") {
      nextAltInvalid = true;
      setAltInvalid(true);
    } else {
      nextAltInvalid = false;
      setAltInvalid(false);
    }

    if (spdFlush.kind === "committed") {
      nextPendingSpd = spdFlush.value;
      nextSpdInvalid = false;
      setPendingSpd(spdFlush.value);
      setSpdInvalid(false);
    } else if (spdFlush.kind === "invalid") {
      nextSpdInvalid = true;
      setSpdInvalid(true);
    } else {
      nextSpdInvalid = false;
      setSpdInvalid(false);
    }

    const altitude = nextAltInvalid
      ? current.cruiseAltitude
      : (nextPendingAlt ?? current.cruiseAltitude);
    const speed = nextSpdInvalid
      ? current.cruiseSpeed
      : (nextPendingSpd ?? current.cruiseSpeed);
    const sameWaypoints =
      waypoints.length === current.waypoints.length &&
      waypoints.every((wp, i) => wp === current.waypoints[i]);
    if (nextAltInvalid && sameWaypoints && speed === current.cruiseSpeed) {
      return;
    }
    if (
      nextSpdInvalid &&
      sameWaypoints &&
      altitude === current.cruiseAltitude
    ) {
      return;
    }
    onRouteChange(key, {
      waypoints,
      cruiseAltitude: altitude,
      cruiseSpeed: speed,
    });
    if (options?.announce) {
      onSuggestStatus?.(
        infoStatus(options.announce.key, options.announce.vars)
      );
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
      announce: {
        key: "fps.od.appliedAts",
        vars: {
          count: aircraft.length,
          waypoints: waypoints.length,
        },
      },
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
        announce: {
          key: "fps.od.suggestedAll",
          vars: {
            count: aircraft.length,
            waypoints: result.waypoints.length,
          },
        },
      });
    } else {
      onSuggestStatus?.(
        "error" in result
          ? errorStatus("fps.status.errorDetail", { detail: result.error })
          : infoStatus("fps.route.noRouteForOd")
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
          {t("fps.od.aircraftCount", { count: aircraft.length })}
        </span>
      </button>
      {expanded && (
        <div className="p-4 space-y-3 border-t border-atc-border">
          {routesDiverge && (
            <p className="text-xs text-atc-warning border border-atc-warning/40 rounded px-2 py-1.5 bg-atc-warning/10">
              {t("fps.od.routesDiverge")}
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
                {suggesting
                  ? t("fps.od.suggestingEllipsis")
                  : t("fps.od.suggest")}
              </button>
              <span className="text-xs text-atc-text-muted font-medium">—</span>
              <span className="text-xs text-atc-text-muted">
                {t("fps.od.orChooseAts")}
              </span>
            </div>
            <AtsRouteSearch
              originIcao={origin}
              destinationIcao={destination}
              atsRoutes={atsRoutes}
              onSelect={handleAtsSelect}
            />
          </div>
          <div className="space-y-2">
            <input
              type="text"
              value={waypointsText}
              onChange={(e) => setWaypointsText(e.target.value)}
              placeholder="KOITO, BOKJO, AOIKU"
              className="w-full px-3 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                         text-atc-text font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent"
            />
            <div className="flex gap-2 items-start">
              <div className="w-28 shrink-0">
                <NumericTextInput
                  key={`od-alt-${key}`}
                  ref={altInputRef}
                  rule={numericFieldRules.cruiseAltitudeFt}
                  value={cruiseAlt}
                  messages={cruiseAltitudeMessages}
                  onCommit={setPendingAlt}
                  onInvalidChange={setAltInvalid}
                  title={t("fps.route.cruiseAlt")}
                  aria-label={t("fps.od.groupCruiseAlt")}
                  className="w-full px-2 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                             text-atc-text"
                />
              </div>
              <div className="w-28 shrink-0">
                <NumericTextInput
                  key={`od-spd-${key}`}
                  ref={spdInputRef}
                  rule={numericFieldRules.cruiseSpeedKt}
                  value={cruiseSpd}
                  onCommit={setPendingSpd}
                  onInvalidChange={setSpdInvalid}
                  title={t("fps.route.cruiseSpd")}
                  aria-label={t("fps.od.groupCruiseSpd")}
                  className="w-full px-2 py-1.5 text-sm bg-atc-bg border border-atc-border rounded
                             text-atc-text"
                />
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={applyToGroup}
              className="px-3 py-1.5 text-xs font-bold bg-atc-accent text-white rounded
                         hover:opacity-90"
            >
              {t("fps.od.applyAll", { count: aircraft.length })}
            </button>
            <p className="text-xs text-atc-text-muted">
              {t("fps.od.applyHelper")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
