"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import { postAtcClearance } from "@/utility/api/atcClearance";
import type { AircraftLocationDto } from "@/utility/api/location";
import {
  isAltitudeClearanceRecorded,
  isGroundSpeedClearanceRecorded,
  isHeadingClearanceRecorded,
} from "@/utility/aircraft/atcClearanceMemoLine";
import {
  formatDisplayWholeNumber,
  toDisplayWholeNumber,
} from "@/utility/display/formatWholeNumber";
import {
  draftsFromInstructedVector,
  parseInstructionFieldDrafts,
  type InstructionFieldDrafts,
  type InstructionFieldErrors,
  type InstructionFieldKey,
} from "@/utility/display/instructionIntegerInput";
import { stepInstructionFieldDraft } from "@/utility/display/instructionFieldStepper";

interface MemoEntry {
  altitude: number;
  groundSpeed: number;
  heading: number;
}

function memoEntryFromLocation(loc: AircraftLocationDto): MemoEntry {
  return {
    altitude: toDisplayWholeNumber(loc.position.altitude),
    groundSpeed: toDisplayWholeNumber(loc.vector.groundSpeed),
    heading: toDisplayWholeNumber(loc.vector.heading),
  };
}

function memoEntryFromAtcClearance(
  clearance: NonNullable<AircraftLocationDto["atcClearance"]>
): MemoEntry {
  return {
    altitude: toDisplayWholeNumber(clearance.altitude),
    groundSpeed: toDisplayWholeNumber(clearance.groundSpeed),
    heading: toDisplayWholeNumber(clearance.heading),
  };
}

function formatMemoStatusLine(entry: MemoEntry): string {
  return `${formatDisplayWholeNumber(entry.altitude)}ft / ${formatDisplayWholeNumber(entry.groundSpeed)}kts / ${formatDisplayWholeNumber(entry.heading)}°`;
}

function formatRecordedMemoLine(entry: MemoEntry): string {
  const parts: string[] = [];
  if (isAltitudeClearanceRecorded(entry)) {
    parts.push(`${formatDisplayWholeNumber(entry.altitude)}ft`);
  }
  if (isGroundSpeedClearanceRecorded(entry)) {
    parts.push(`${formatDisplayWholeNumber(entry.groundSpeed)}kts`);
  }
  if (isHeadingClearanceRecorded(entry)) {
    parts.push(`${formatDisplayWholeNumber(entry.heading)}°`);
  }
  return parts.join(" / ");
}

function hasRecordedMemoAxis(entry: MemoEntry): boolean {
  return (
    isAltitudeClearanceRecorded(entry) ||
    isGroundSpeedClearanceRecorded(entry) ||
    isHeadingClearanceRecorded(entry)
  );
}

async function fetchSelectedAircraftLocation(
  callsign: string
): Promise<AircraftLocationDto | null> {
  try {
    const response = await fetch("/api/aircraft/location/all", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as AircraftLocationDto[];
    return data.find((a) => a.callsign === callsign) ?? null;
  } catch {
    return null;
  }
}

const EMPTY_DRAFTS: InstructionFieldDrafts = {
  altitude: "",
  groundSpeed: "",
  heading: "",
};

const InstructionMemo = () => {
  const { callsign } = useSelectedAircraft();
  const [drafts, setDrafts] = useState<InstructionFieldDrafts>(EMPTY_DRAFTS);
  const [fieldErrors, setFieldErrors] = useState<InstructionFieldErrors>({});
  const [memo, setMemo] = useState<MemoEntry | null>(null);
  const [currentState, setCurrentState] = useState<MemoEntry | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  // After a rejected RECORD, keep drafts across same-callsign location refresh.
  const rejectedDraftRef = useRef(false);
  // Selection generation: RECORD stamps recordedGen so a late initial fetch cannot clobber it.
  const selectGenRef = useRef(0);
  const recordedGenRef = useRef(0);
  // Latest selection: closure `callsign` is stale after A→B→A while RECORD awaits.
  const selectedCallsignRef = useRef<string | null>(null);

  const applyEntryToDrafts = useCallback((entry: MemoEntry) => {
    setDrafts(draftsFromInstructedVector(entry));
  }, []);

  useEffect(() => {
    selectedCallsignRef.current =
      callsign && callsign.length >= 2 ? callsign : null;
    setFieldErrors({});
    setRecordError(null);
    rejectedDraftRef.current = false;
    // Drop previous aircraft Current state / Recorded memo so Refresh and the
    // Recorded block cannot show the prior callsign while the new fetch is in flight.
    setCurrentState(null);
    setMemo(null);
    if (!callsign || callsign.length < 2) {
      setDrafts(EMPTY_DRAFTS);
      return;
    }
    const gen = ++selectGenRef.current;
    let cancelled = false;
    void (async () => {
      const loc = await fetchSelectedAircraftLocation(callsign);
      // Same stale-result guard as the 3 s interval path below.
      if (cancelled || !loc) return;
      const entry = memoEntryFromLocation(loc);
      setCurrentState(entry);
      if (!rejectedDraftRef.current) {
        applyEntryToDrafts(entry);
      }
      // recordedGen < gen means no successful RECORD yet for this selection.
      if (recordedGenRef.current < gen) {
        setMemo(
          loc.atcClearance != null
            ? memoEntryFromAtcClearance(loc.atcClearance)
            : null
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [callsign, applyEntryToDrafts]);

  useEffect(() => {
    if (!callsign || callsign.length < 2) return;
    let cancelled = false;
    const interval = setInterval(() => {
      void (async () => {
        const loc = await fetchSelectedAircraftLocation(callsign);
        // Drop results after aircraft switch / unmount (matches initial-fetch cancel).
        if (cancelled) return;
        if (loc) {
          setCurrentState(memoEntryFromLocation(loc));
        } else {
          setCurrentState(null);
        }
      })();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [callsign]);

  const handleFillFromCurrent = () => {
    if (currentState) {
      applyEntryToDrafts(currentState);
      setFieldErrors({});
      setRecordError(null);
      rejectedDraftRef.current = false;
    }
  };

  const handleDraftChange = (key: InstructionFieldKey, raw: string) => {
    setRecordError(null);
    setFieldErrors((prev) => {
      if (prev[key] === undefined) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      if (Object.keys(next).length === 0) {
        rejectedDraftRef.current = false;
      }
      return next;
    });
    setDrafts((prev) => ({ ...prev, [key]: raw }));
  };

  const handleDraftStepKeyDown = (
    key: InstructionFieldKey,
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    const nextDraft = stepInstructionFieldDraft(
      key,
      drafts[key],
      event.key === "ArrowUp" ? "up" : "down"
    );
    if (nextDraft === null) {
      return;
    }
    if (nextDraft === drafts[key]) {
      return;
    }
    event.preventDefault();
    handleDraftChange(key, nextDraft);
  };

  const handleRecord = async () => {
    if (!callsign || callsign.length < 2) return;
    setRecordError(null);
    const parsed = parseInstructionFieldDrafts(drafts);
    if (!parsed.ok) {
      setFieldErrors(parsed.errors);
      rejectedDraftRef.current = true;
      return;
    }
    setFieldErrors({});
    setRecording(true);
    // Apply finished RECORD by selected callsign (not generation): A→B→A keeps A's result.
    const recordCallsign = callsign;
    try {
      const { altitude, groundSpeed, heading } = parsed.value;
      const ok = await postAtcClearance(recordCallsign, {
        instructedAltitude: altitude,
        instructedGroundSpeed: groundSpeed,
        instructedHeading: heading,
      });
      if (selectedCallsignRef.current !== recordCallsign) {
        return;
      }
      if (!ok) {
        setRecordError("Failed to save clearance to server.");
        return;
      }
      rejectedDraftRef.current = false;
      recordedGenRef.current = selectGenRef.current;
      setMemo({
        altitude: toDisplayWholeNumber(altitude),
        groundSpeed: toDisplayWholeNumber(groundSpeed),
        heading: toDisplayWholeNumber(heading),
      });
      setDrafts(draftsFromInstructedVector(parsed.value));
    } finally {
      setRecording(false);
    }
  };

  const fields = [
    {
      key: "altitude" as const,
      label: "Altitude",
      unit: "ft",
    },
    {
      key: "groundSpeed" as const,
      label: "Speed",
      unit: "kts",
    },
    {
      key: "heading" as const,
      label: "Heading",
      unit: "°",
    },
  ] as const;

  if (!callsign || callsign.length < 2) {
    return (
      <div className="bg-atc-surface border border-atc-border rounded-lg p-3">
        <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-2">
          INSTRUCTION MEMO
        </h3>
        <p className="text-sm text-atc-text-muted">
          Select aircraft to record your instruction memo
        </p>
      </div>
    );
  }

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-3">
      <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-2">
        INSTRUCTION MEMO
      </h3>
      <details
        data-testid="instruction-memo-help"
        className="text-xs text-atc-text-muted mb-2"
      >
        <summary className="cursor-pointer select-none">
          RECORD saves ATC clearance (integers; 0 skips an axis)
        </summary>
        <p className="mt-2">
          Shared on all radar clients. Same JSON shape as pilot control;
          semantics are controller clearance memo only. Leave a field at 0 to
          skip recording that axis (radar memo only shows differences for
          recorded axes; use 360° for north). Whole decimal integers only —
          decimals and exponents (e.g. 1e3) are rejected.
        </p>
      </details>

      {currentState && (
        <div className="mb-2 p-2 bg-atc-surface-elevated border border-atc-border rounded">
          <div className="text-xs font-semibold text-atc-text-muted mb-1">
            Current state
          </div>
          <div className="text-sm font-mono text-atc-text">
            {formatMemoStatusLine(currentState)}
          </div>
          <button
            type="button"
            onClick={handleFillFromCurrent}
            className="mt-1 text-xs text-atc-accent hover:text-atc-accent-hover transition-colors"
          >
            Refresh inputs from current
          </button>
        </div>
      )}

      <div className="space-y-2">
        {fields.map(({ key, label, unit }) => (
          <div key={key} className="group relative">
            <label
              htmlFor={`memo-${key}`}
              className="block text-xs font-semibold text-atc-text-muted mb-1"
            >
              {label}
            </label>
            <input
              type="text"
              id={`memo-${key}`}
              value={drafts[key]}
              inputMode="numeric"
              onKeyDown={(event) => handleDraftStepKeyDown(key, event)}
              onChange={(e) => {
                handleDraftChange(key, e.target.value);
              }}
              className="w-full px-3 py-1.5 bg-atc-surface-elevated border border-atc-border rounded
                         text-atc-text text-sm font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent
                         hover:border-atc-text-muted"
            />
            <span className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs text-atc-text-muted font-mono">
              {unit}
            </span>
            {fieldErrors[key] && (
              <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
                {fieldErrors[key]}
              </p>
            )}
          </div>
        ))}

        <button
          type="button"
          onClick={() => void handleRecord()}
          disabled={recording}
          className="w-full mt-2 px-4 py-2 bg-atc-surface-elevated text-atc-text font-bold text-sm
                     rounded-lg border border-atc-accent
                     transition-colors duration-200
                     hover:bg-atc-accent hover:text-white
                     focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                     disabled:opacity-50 disabled:pointer-events-none"
        >
          {recording ? "RECORDING…" : "RECORD (記録)"}
        </button>

        {recordError && (
          <p className="mt-2 text-xs text-red-400 font-mono" role="alert">
            {recordError}
          </p>
        )}

        {memo && hasRecordedMemoAxis(memo) && (
          <div className="mt-4 p-3 bg-atc-surface-elevated/80 border border-atc-border rounded text-xs font-mono text-atc-text-muted">
            <div className="font-semibold text-atc-text mb-1">
              Recorded memo:
            </div>
            <div>{formatRecordedMemoLine(memo)}</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InstructionMemo;
