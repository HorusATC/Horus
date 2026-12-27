"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/context/localeContext";
import { AtsRouteSearch } from "./AtsRouteSearch";
import { RouteFixList } from "./RouteFixList";
import { suggestRoute } from "@/utility/api/ats";
import {
  errorStatus,
  infoStatus,
  type SetupStatus,
} from "@/utility/flightPlanSetup/setupStatus";
import { appendFix } from "@/utility/flightPlanSetup/routeEdits";
import type { ScenarioAircraft } from "@/types/scenario";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import type { Waypoint } from "@/utility/AtsRouteManager/RouteInterfaces/Waypoint";
import type { RadioNavigationAid } from "@/utility/AtsRouteManager/RouteInterfaces/RadioNavigationAid";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";
import { ATC_ALTITUDE_STEP_ERROR_MESSAGE } from "@/utility/display/atcAltitudeStep";
import { NumericTextInput } from "@/components/NumericTextInput";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

export type AircraftRouteDef = {
  waypoints: string[];
  cruiseAltitude: number;
  cruiseSpeed: number;
};

interface AircraftRouteEditorProps {
  aircraft: ScenarioAircraft | null;
  atsRoutes: { atsLowerRoutes: Route[]; rnavRoutes: Route[] };
  fixSources: { waypoints: Waypoint[]; radioNavAids: RadioNavigationAid[] };
  onApplyRoute: (
    route: AircraftRouteDef,
    applyOptions?: { callsign: string }
  ) => void;
  onSuggestStatus?: (status: SetupStatus | null) => void;
}

const cruiseAltitudeMessages = {
  syntax: ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  "not-integer": ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  "off-step": ATC_ALTITUDE_STEP_ERROR_MESSAGE,
};

export function AircraftRouteEditor({
  aircraft,
  atsRoutes,
  fixSources,
  onApplyRoute,
  onSuggestStatus,
}: AircraftRouteEditorProps) {
  const { t } = useLocale();
  const [suggesting, setSuggesting] = useState(false);
  const [fixSearch, setFixSearch] = useState("");

  useEffect(() => {
    setFixSearch("");
  }, [aircraft?.flightPlan.callsign]);

  const fixNameList = useMemo(() => {
    const names = new Map<string, string>();
    for (const waypoint of fixSources.waypoints) {
      names.set(waypoint.name.toUpperCase(), waypoint.name);
    }
    for (const aid of fixSources.radioNavAids) {
      names.set(aid.name.toUpperCase(), aid.name);
    }
    return Array.from(names.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [fixSources.waypoints, fixSources.radioNavAids]);

  const fixSearchMatches = useMemo(() => {
    const query = fixSearch.trim().toUpperCase();
    if (!query || fixNameList.length === 0) return [];
    const prefix: string[] = [];
    const other: string[] = [];
    for (const name of fixNameList) {
      const upper = name.toUpperCase();
      if (upper.startsWith(query)) prefix.push(name);
      else if (upper.includes(query)) other.push(name);
    }
    return [...prefix, ...other].slice(0, 25);
  }, [fixNameList, fixSearch]);

  const commit = (
    waypoints: string[],
    altitude?: number,
    speed?: number,
    applyOptions?: { callsign: string }
  ) => {
    onApplyRoute(
      {
        waypoints,
        cruiseAltitude:
          altitude ?? aircraft?.flightPlan.cruiseAltitude ?? 31000,
        cruiseSpeed: speed ?? aircraft?.flightPlan.cruiseSpeed ?? 450,
      },
      applyOptions
    );
  };

  const appendFixFromCatalog = (rawName: string) => {
    if (!aircraft) return;
    const fp = aircraft.flightPlan;
    const current = fp.route.map((waypoint) => waypoint.fix);
    const result = appendFix(
      current,
      rawName,
      new Set([
        fp.departureAirport.toUpperCase(),
        fp.arrivalAirport.toUpperCase(),
      ])
    );
    if (!result.ok) {
      onSuggestStatus?.(
        infoStatus(
          result.reason === "duplicate"
            ? t("fps.status.fixAlreadyOnRoute", { fix: rawName.trim() })
            : t("fps.route.enterFixName")
        )
      );
      return;
    }
    commit(result.waypoints);
    onSuggestStatus?.(
      infoStatus(
        t("fps.route.addedFix", {
          fix: rawName.trim().toUpperCase(),
          callsign: fp.callsign,
        })
      )
    );
  };

  const handleAtsSelect = (waypoints: string[]) => {
    commit(waypoints);
    onSuggestStatus?.(
      infoStatus(
        t("fps.route.appliedAts", {
          callsign: aircraft?.flightPlan.callsign ?? "?",
          count: waypoints.length,
        })
      )
    );
  };

  const handleSuggestRoute = async () => {
    if (!aircraft) return;
    const forCallsign = aircraft.flightPlan.callsign;
    const { departureAirport: origin, arrivalAirport: destination } =
      aircraft.flightPlan;
    setSuggesting(true);
    onSuggestStatus?.(null);
    const result = await suggestRoute(origin, destination);
    setSuggesting(false);
    if ("waypoints" in result && result.waypoints.length > 0) {
      commit(result.waypoints, undefined, undefined, {
        callsign: forCallsign,
      });
      onSuggestStatus?.(
        infoStatus(
          t("fps.route.suggested", {
            callsign: forCallsign,
            count: result.waypoints.length,
          })
        )
      );
    } else {
      onSuggestStatus?.(
        "error" in result
          ? errorStatus(t("fps.status.errorDetail", { detail: result.error }))
          : infoStatus(t("fps.route.noRouteForOd"))
      );
    }
  };

  if (!aircraft) {
    return (
      <div className="text-sm text-[#6b6256]">
        {t("fps.route.selectAircraft")}
      </div>
    );
  }

  const fp = aircraft.flightPlan;
  const waypoints = fp.route.map((waypoint) => waypoint.fix);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
          {t("fps.route.title")}
        </h2>
        <p className="mt-1 font-[family-name:var(--font-geist-mono)] text-lg text-[#1c1915]">
          {fp.callsign}
          <span className="ml-2 text-sm text-[#6b6256]">
            {fp.departureAirport} → {fp.arrivalAirport}
          </span>
        </p>
        <p className="mt-1 text-sm text-[#6b6256]">{t("fps.route.helper")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            void handleSuggestRoute();
          }}
          disabled={suggesting}
          className="rounded-full bg-[#1c1915] px-4 py-2 text-sm font-semibold text-[#f4efe4] hover:bg-[#3f3830] disabled:opacity-40"
        >
          {suggesting ? t("fps.route.suggesting") : t("fps.route.suggestAgain")}
        </button>
        <span className="text-sm text-[#8a7d6b]">
          {t("fps.route.orPickAirway")}
        </span>
      </div>
      <AtsRouteSearch
        originIcao={fp.departureAirport}
        destinationIcao={fp.arrivalAirport}
        atsRoutes={atsRoutes}
        onSelect={handleAtsSelect}
      />
      <RouteFixList waypoints={waypoints} onChange={(next) => commit(next)} />
      <div className="space-y-1">
        <label className="block text-xs text-[#6b6256]">
          {t("fps.route.addFix")}
        </label>
        <input
          type="text"
          value={fixSearch}
          onChange={(event) => setFixSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || fixSearchMatches.length === 0) {
              return;
            }
            const firstMatch = fixSearchMatches[0];
            if (!firstMatch) return;
            event.preventDefault();
            appendFixFromCatalog(firstMatch);
            setFixSearch("");
          }}
          placeholder={t("fps.route.fixPlaceholder")}
          className="w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 font-[family-name:var(--font-geist-mono)] text-sm text-[#1c1915] outline-none focus:border-[#c2410c]"
          autoComplete="off"
        />
        {fixNameList.length === 0 ? (
          <p className="text-xs text-[#8a7d6b]">
            {t("fps.route.fixListLoading")}
          </p>
        ) : fixSearch.trim() && fixSearchMatches.length === 0 ? (
          <p className="text-xs text-[#8a7d6b]">
            {t("fps.route.noMatchingFix")}
          </p>
        ) : fixSearchMatches.length > 0 ? (
          <ul
            className="max-h-40 overflow-y-auto rounded-xl border border-[#e4d8c4] bg-white font-[family-name:var(--font-geist-mono)] text-sm"
            role="listbox"
          >
            {fixSearchMatches.map((name) => (
              <li
                key={name}
                className="border-b border-[#f4efe4] last:border-b-0"
              >
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-[#1c1915] hover:bg-[#f4efe4]"
                  onClick={() => {
                    appendFixFromCatalog(name);
                    setFixSearch("");
                  }}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">
            {t("fps.route.cruiseAlt")}
          </span>
          <NumericTextInput
            key={`alt-${fp.callsign}`}
            rule={numericFieldRules.cruiseAltitudeFt}
            value={fp.cruiseAltitude}
            format={formatDisplayWholeNumber}
            messages={cruiseAltitudeMessages}
            onCommit={(altitude) => {
              if (altitude === fp.cruiseAltitude) return;
              commit(
                fp.route.map((waypoint) => waypoint.fix),
                altitude,
                fp.cruiseSpeed
              );
            }}
            className="w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]"
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">
            {t("fps.route.cruiseSpd")}
          </span>
          <NumericTextInput
            key={`spd-${fp.callsign}`}
            rule={numericFieldRules.cruiseSpeedKt}
            value={fp.cruiseSpeed}
            onCommit={(speed) => {
              if (speed === fp.cruiseSpeed) return;
              commit(
                fp.route.map((waypoint) => waypoint.fix),
                fp.cruiseAltitude,
                speed
              );
            }}
            className="w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]"
          />
        </label>
      </div>
    </div>
  );
}
