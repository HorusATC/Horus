"use client";

import React, { useEffect, useRef, useState } from "react";
import CollapsiblePanel from "@/components/ui/collapsiblePanel";
import {
  NumericTextInput,
  type NumericTextInputHandle,
} from "@/components/NumericTextInput";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import {
  postAltitudeConstraint,
  type AltitudeConstraintRequestDto,
  type AltitudeConstraintResponseDto,
} from "@/utility/api/altitudeConstraint";
import {
  fetchFlightPlan,
  type FlightPlanStatus,
} from "@/utility/api/flightPlan";
import {
  FLIGHT_PLAN_CHANGED_EVENT,
  notifyFlightPlanChanged,
  type FlightPlanChangedDetail,
} from "@/utility/api/flightPlanChanged";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

const SETTABLE_CONSTRAINTS = ["AT", "AT_OR_ABOVE", "AT_OR_BELOW"] as const;
type SettableConstraint = (typeof SETTABLE_CONSTRAINTS)[number];

const DEFERRED_NAV_MODES = new Set(["HEADING", "DIRECT_TO", "HOLDING"]);

type RoutePoint = NonNullable<FlightPlanStatus["route"]>[number];

function hasActiveConstraint(point: RoutePoint): boolean {
  return (
    point.constraint != null &&
    point.constraint !== "NONE" &&
    point.altitude != null
  );
}

function formatPointConstraint(point: RoutePoint): string {
  if (!hasActiveConstraint(point)) {
    return "NONE";
  }
  return `${point.constraint} ${formatDisplayWholeNumber(point.altitude!)} ft`;
}

function panelSummary(
  callsign: string | null,
  status: FlightPlanStatus | null
): string {
  if (!callsign) {
    return "—";
  }
  if (status == null) {
    return "—";
  }
  if (!status.hasFlightPlan || (status.route?.length ?? 0) === 0) {
    return "NO PLAN";
  }
  const count = (status.route ?? []).filter(hasActiveConstraint).length;
  return count === 0 ? "NONE" : `${count} SET`;
}

function successStatusLine(data: AltitudeConstraintResponseDto): string {
  if (data.constraint === "NONE") {
    const previous =
      data.previousConstraint !== "NONE" && data.previousAltitudeFt != null
        ? ` (was ${data.previousConstraint} ${formatDisplayWholeNumber(data.previousAltitudeFt)} ft)`
        : "";
    return `CLEARED ${data.fix}${previous}`;
  }
  const altitude =
    data.altitudeFt != null
      ? ` ${formatDisplayWholeNumber(data.altitudeFt)} ft`
      : "";
  return `SET ${data.fix} ${data.constraint}${altitude}`;
}

const AltitudeConstraintControl: React.FC = () => {
  const { callsign } = useSelectedAircraft();
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<FlightPlanStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [constraint, setConstraint] = useState<SettableConstraint>("AT");
  const [altitudeFt, setAltitudeFt] = useState(10000);
  const [altitudeInvalid, setAltitudeInvalid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [unableFixes, setUnableFixes] = useState<string[]>([]);
  const [navHint, setNavHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const altitudeInputRef = useRef<NumericTextInputHandle>(null);
  const fetchRequestIdRef = useRef(0);
  const postRequestIdRef = useRef(0);
  const postAbortRef = useRef<AbortController | null>(null);
  const aliveRef = useRef(true);
  const callsignRef = useRef(callsign);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      postAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    callsignRef.current = callsign;
    fetchRequestIdRef.current += 1;
    postRequestIdRef.current += 1;
    postAbortRef.current?.abort();
    postAbortRef.current = null;
    setStatus(null);
    setSelectedIndex(-1);
    setConstraint("AT");
    setAltitudeFt(10000);
    setAltitudeInvalid(false);
    setSubmitting(false);
    setFeedback(null);
    setUnableFixes([]);
    setNavHint(null);
    setError(null);
  }, [callsign]);

  useEffect(() => {
    if (!expanded || !callsign) {
      return;
    }

    const requestId = fetchRequestIdRef.current + 1;
    fetchRequestIdRef.current = requestId;
    const controller = new AbortController();
    setLoading(true);

    void (async () => {
      const data = await fetchFlightPlan(callsign, controller.signal);
      if (
        !aliveRef.current ||
        fetchRequestIdRef.current !== requestId ||
        controller.signal.aborted
      ) {
        return;
      }
      setStatus(data);
      setLoading(false);
    })();

    return () => {
      fetchRequestIdRef.current += 1;
      controller.abort();
    };
  }, [expanded, callsign, refreshNonce]);

  useEffect(() => {
    if (!callsign) {
      return;
    }
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<FlightPlanChangedDetail>).detail;
      if (detail?.callsign !== callsign) {
        return;
      }
      if (!expanded) {
        const requestId = fetchRequestIdRef.current + 1;
        fetchRequestIdRef.current = requestId;
        const controller = new AbortController();
        void (async () => {
          const data = await fetchFlightPlan(callsign, controller.signal);
          if (
            !aliveRef.current ||
            fetchRequestIdRef.current !== requestId ||
            controller.signal.aborted
          ) {
            return;
          }
          setStatus(data);
        })();
        return;
      }
      setRefreshNonce((n) => n + 1);
    };
    window.addEventListener(FLIGHT_PLAN_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(FLIGHT_PLAN_CHANGED_EVENT, onChanged);
    };
  }, [callsign, expanded]);

  const route = status?.route ?? [];
  const selectedPoint =
    selectedIndex >= 0 && selectedIndex < route.length
      ? route[selectedIndex]
      : null;

  const fixNameCounts = new Map<string, number>();
  for (const point of route) {
    fixNameCounts.set(point.fix, (fixNameCounts.get(point.fix) ?? 0) + 1);
  }
  const selectedFixRepeats =
    selectedPoint != null && (fixNameCounts.get(selectedPoint.fix) ?? 0) > 1;

  const syncFormFromPoint = (point: RoutePoint | null) => {
    if (point == null) {
      setConstraint("AT");
      setAltitudeFt(10000);
      setAltitudeInvalid(false);
      return;
    }
    const nextConstraint =
      point.constraint === "AT" ||
      point.constraint === "AT_OR_ABOVE" ||
      point.constraint === "AT_OR_BELOW"
        ? point.constraint
        : "AT";
    setConstraint(nextConstraint);
    setAltitudeFt(
      point.altitude != null && Number.isFinite(point.altitude)
        ? point.altitude
        : 10000
    );
    setAltitudeInvalid(false);
  };

  const onSelectWaypoint = (index: number) => {
    setSelectedIndex(index);
    syncFormFromPoint(
      index >= 0 && index < route.length ? (route[index] ?? null) : null
    );
    setError(null);
  };

  const clearFeedback = () => {
    setFeedback(null);
    setUnableFixes([]);
    setNavHint(null);
    setError(null);
  };

  const applySuccess = (data: AltitudeConstraintResponseDto) => {
    setFeedback(successStatusLine(data));
    setUnableFixes(data.unreachableAltitudeConstraints ?? []);
    setNavHint(
      DEFERRED_NAV_MODES.has(data.navigationMode)
        ? "Saved; applies after RESUME OWN NAVIGATION"
        : null
    );
    setError(null);
    notifyFlightPlanChanged(data.callsign);
  };

  const handleSet = async () => {
    if (!callsign || selectedPoint == null || submitting) {
      return;
    }
    const flushResult = altitudeInputRef.current?.flush() ?? {
      kind: "unchanged" as const,
    };
    if (flushResult.kind === "invalid") {
      return;
    }
    const committedAltitude =
      flushResult.kind === "committed" ? flushResult.value : altitudeFt;

    setSubmitting(true);
    clearFeedback();
    const requestId = postRequestIdRef.current + 1;
    postRequestIdRef.current = requestId;
    const controller = new AbortController();
    postAbortRef.current = controller;

    const body: AltitudeConstraintRequestDto = {
      fix: selectedPoint.fix,
      constraint,
      altitudeFt: committedAltitude,
    };
    const result = await postAltitudeConstraint(
      callsign,
      body,
      controller.signal
    );

    if (
      !aliveRef.current ||
      postRequestIdRef.current !== requestId ||
      controller.signal.aborted ||
      callsignRef.current !== callsign
    ) {
      return;
    }

    if (result.ok) {
      applySuccess(result.data);
      setAltitudeFt(committedAltitude);
    } else {
      setError(result.message);
    }
    setSubmitting(false);
  };

  const handleClear = async () => {
    if (
      !callsign ||
      selectedPoint == null ||
      !hasActiveConstraint(selectedPoint) ||
      submitting
    ) {
      return;
    }

    setSubmitting(true);
    clearFeedback();
    const requestId = postRequestIdRef.current + 1;
    postRequestIdRef.current = requestId;
    const controller = new AbortController();
    postAbortRef.current = controller;

    const body: AltitudeConstraintRequestDto = {
      fix: selectedPoint.fix,
      constraint: "NONE",
    };
    const result = await postAltitudeConstraint(
      callsign,
      body,
      controller.signal
    );

    if (
      !aliveRef.current ||
      postRequestIdRef.current !== requestId ||
      controller.signal.aborted ||
      callsignRef.current !== callsign
    ) {
      return;
    }

    if (result.ok) {
      applySuccess(result.data);
      setConstraint("AT");
    } else {
      setError(result.message);
    }
    setSubmitting(false);
  };

  const summary = panelSummary(callsign, status);
  const setDisabled =
    !callsign ||
    selectedPoint == null ||
    altitudeInvalid ||
    submitting ||
    loading;
  const clearDisabled =
    !callsign ||
    selectedPoint == null ||
    !hasActiveConstraint(selectedPoint) ||
    submitting ||
    loading;

  return (
    <CollapsiblePanel
      id="altitude-constraint"
      title="CROSSING ALTITUDE"
      summary={summary}
      defaultExpanded={false}
      onExpandedChange={setExpanded}
    >
      {!callsign ? (
        <p className="text-xs text-atc-text-muted">Select aircraft</p>
      ) : loading && status == null ? (
        <p className="text-xs text-atc-text-muted">Loading...</p>
      ) : status == null || !status.hasFlightPlan || route.length === 0 ? (
        <p
          data-testid="altitude-constraint-empty"
          className="text-xs text-atc-text-muted"
        >
          No active flight plan
        </p>
      ) : (
        <div className="space-y-2" data-testid="altitude-constraint-form">
          <label className="block text-xs text-atc-text-muted">
            Fix
            <select
              data-testid="altitude-constraint-fix"
              className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded"
              value={selectedIndex < 0 ? "" : String(selectedIndex)}
              onChange={(e) => {
                const next = e.target.value;
                onSelectWaypoint(next === "" ? -1 : Number(next));
              }}
            >
              <option value="">Select waypoint</option>
              {route.map((point, index) => (
                <option key={`${point.fix}-${index}`} value={String(index)}>
                  {index + 1}. {point.fix} ({formatPointConstraint(point)})
                </option>
              ))}
            </select>
          </label>
          {selectedFixRepeats && (
            <p
              data-testid="altitude-constraint-duplicate-note"
              className="text-[10px] text-atc-text-muted"
            >
              Duplicate fix name: backend applies to the first remaining
              occurrence
            </p>
          )}
          <label className="block text-xs text-atc-text-muted">
            Constraint
            <select
              data-testid="altitude-constraint-type"
              className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded"
              value={constraint}
              onChange={(e) =>
                setConstraint(e.target.value as SettableConstraint)
              }
            >
              {SETTABLE_CONSTRAINTS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-atc-text-muted">
            Altitude (ft)
            <NumericTextInput
              ref={altitudeInputRef}
              rule={numericFieldRules.crossingAltitudeFt}
              value={altitudeFt}
              onCommit={(value) => {
                setAltitudeFt(value);
                setAltitudeInvalid(false);
              }}
              onInvalidChange={setAltitudeInvalid}
              aria-label="Crossing altitude ft"
              className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="altitude-constraint-set"
              className="flex-1 px-2 py-1.5 text-xs font-semibold bg-atc-accent text-atc-bg rounded hover:opacity-90 disabled:opacity-40"
              disabled={setDisabled}
              onClick={() => void handleSet()}
            >
              SET RESTRICTION
            </button>
            <button
              type="button"
              data-testid="altitude-constraint-clear"
              className="flex-1 px-2 py-1.5 text-xs font-semibold border border-atc-border text-atc-text rounded hover:opacity-90 disabled:opacity-40"
              disabled={clearDisabled}
              onClick={() => void handleClear()}
            >
              CLEAR RESTRICTION
            </button>
          </div>
          {feedback && (
            <p
              data-testid="altitude-constraint-feedback"
              className="text-xs text-green-400 break-words"
            >
              {feedback}
            </p>
          )}
          {unableFixes.length > 0 && (
            <p
              data-testid="altitude-constraint-unable"
              className="text-xs text-amber-400 break-words"
            >
              UNABLE ALT: {unableFixes.join(", ")}
            </p>
          )}
          {navHint && (
            <p
              data-testid="altitude-constraint-nav-hint"
              className="text-[10px] text-atc-text-muted break-words"
            >
              {navHint}
            </p>
          )}
          {error && (
            <p
              data-testid="altitude-constraint-error"
              className="text-xs text-red-400 break-words"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </CollapsiblePanel>
  );
};

export default AltitudeConstraintControl;
