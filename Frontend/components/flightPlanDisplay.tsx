"use client";

import React, { useEffect, useState } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import {
  fetchFlightPlan,
  type FlightPlanStatus,
} from "@/utility/api/flightPlan";
import {
  FLIGHT_PLAN_CHANGED_EVENT,
  type FlightPlanChangedDetail,
} from "@/utility/api/flightPlanChanged";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";

const FlightPlanDisplay: React.FC = () => {
  const { callsign } = useSelectedAircraft();
  const [status, setStatus] = useState<FlightPlanStatus | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!callsign) {
      setStatus(null);
      setLoading(false);
      return;
    }
    setStatus(null);
    let cancelled = false;
    const requestedCallsign = callsign;
    setLoading(true);

    const applyIfCurrent = (data: FlightPlanStatus | null) => {
      if (cancelled || requestedCallsign !== callsign) {
        return;
      }
      setStatus(data);
    };

    void fetchFlightPlan(requestedCallsign)
      .then(applyIfCurrent)
      .finally(() => {
        if (!cancelled && requestedCallsign === callsign) {
          setLoading(false);
        }
      });

    const refresh = () => {
      if (cancelled) return;
      void fetchFlightPlan(requestedCallsign).then(applyIfCurrent);
    };

    const interval = setInterval(refresh, 5000);

    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<FlightPlanChangedDetail>).detail;
      if (detail?.callsign !== requestedCallsign) return;
      refresh();
    };
    window.addEventListener(FLIGHT_PLAN_CHANGED_EVENT, onChanged);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener(FLIGHT_PLAN_CHANGED_EVENT, onChanged);
    };
  }, [callsign]);

  if (!callsign) {
    return (
      <div className="bg-atc-surface border border-atc-border rounded-lg p-3 shrink-0">
        <p className="text-sm text-atc-text-muted">
          Select aircraft to view flight plan
        </p>
      </div>
    );
  }

  if (loading || !status) {
    return (
      <div className="bg-atc-surface border border-atc-border rounded-lg p-3 shrink-0">
        <p className="text-sm text-atc-text-muted">
          {loading ? "Loading..." : "No flight plan"}
        </p>
      </div>
    );
  }

  const waypoints = status.remainingWaypoints ?? [];
  const hasPlan = status.hasFlightPlan !== false && waypoints.length > 0;

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-3 flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="text-xs font-semibold text-atc-text mb-1 shrink-0">
        FLIGHT PLAN — {status.navigationMode}
      </div>
      {hasPlan ? (
        <>
          {(status.departureAirport || status.arrivalAirport) && (
            <p className="text-xs text-atc-text-muted mb-1 shrink-0">
              {status.departureAirport} → {status.arrivalAirport}
            </p>
          )}
          {status.currentWaypoint && (
            <p className="text-xs text-atc-accent mb-1 shrink-0">
              Current:{" "}
              <span className="font-mono">{status.currentWaypoint}</span>
            </p>
          )}
          {waypoints.length > 0 && (
            <div
              data-testid="flight-plan-waypoint-list"
              className="text-xs font-mono text-atc-text space-y-0.5 min-h-0 max-h-24 overflow-y-auto"
            >
              {waypoints.map((wp, i) => {
                const detail = status.route?.find((r) => r.fix === wp);
                const constraintLabel =
                  detail?.constraint != null &&
                  detail.constraint !== "NONE" &&
                  detail.altitude != null
                    ? ` ${detail.constraint} ${formatDisplayWholeNumber(detail.altitude)}`
                    : "";
                return (
                  <div key={`${wp}-${i}`} className="flex items-center gap-2">
                    <span className="text-atc-text-muted">{i + 1}.</span>
                    <span>
                      {wp}
                      {constraintLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {status.procedureVaActive === true && (
            <p className="text-xs text-atc-text-muted mt-1 shrink-0">
              VA leg active
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-atc-text-muted">No active flight plan</p>
      )}
    </div>
  );
};

export default FlightPlanDisplay;
