"use client";
import React, { useEffect, useRef, useState } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import { controlAircraft as sendControlAircraft } from "@/utility/api/controlAircraft";
import {
  draftsFromInstructedVector,
  parseInstructionFieldDrafts,
  type InstructionFieldDrafts,
  type InstructionFieldErrors,
  type InstructionFieldKey,
} from "@/utility/display/instructionIntegerInput";
import { stepInstructionFieldDraft } from "@/utility/display/instructionFieldStepper";
import {
  DEFAULT_MACH_DRAFT,
  formatMachDraft,
  parseMachInstructionDraft,
  stepMachDraft,
  type SpeedInstructionMode,
} from "@/utility/display/machInstructionInput";
import {
  HEADING_RANGE_ERROR_MESSAGE,
  parseWholeNumberString,
  WHOLE_NUMBER_ERROR_MESSAGE,
} from "@/utility/display/parseWholeNumberString";
import {
  ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  isAtcAltitudeMultipleOf100,
} from "@/utility/display/atcAltitudeStep";

const SPEED_MODES: ReadonlyArray<{
  mode: SpeedInstructionMode;
  label: string;
}> = [
  { mode: "GS", label: "GS (kt)" },
  { mode: "IAS", label: "IAS (kt)" },
  { mode: "MACH", label: "MACH" },
];

const ControlAircraft = () => {
  const {
    callsign,
    instructedVector,
    setInstructedVector,
    speedMode,
    setSpeedMode,
    instructedMach,
    setInstructedMach,
    applyInstructedVectorToRadar,
  } = useSelectedAircraft();
  const [drafts, setDrafts] = useState<InstructionFieldDrafts>(() =>
    draftsFromInstructedVector(instructedVector)
  );
  const [machDraft, setMachDraft] = useState(DEFAULT_MACH_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<InstructionFieldErrors>({});
  const [machError, setMachError] = useState<string | undefined>(undefined);
  const rejectedDraftRef = useRef(false);
  const prevCallsignRef = useRef<string | null>(null);
  const machErrorRef = useRef<string | undefined>(undefined);
  machErrorRef.current = machError;

  useEffect(() => {
    const callsignChanged = prevCallsignRef.current !== callsign;
    prevCallsignRef.current = callsign;
    if (callsignChanged) {
      rejectedDraftRef.current = false;
      setFieldErrors({});
      setMachError(undefined);
      setDrafts(draftsFromInstructedVector(instructedVector));
      if (instructedMach != null) {
        setMachDraft(formatMachDraft(instructedMach));
      }
      return;
    }
    if (!rejectedDraftRef.current) {
      setDrafts(draftsFromInstructedVector(instructedVector));
    }
  }, [callsign, instructedVector, instructedMach]);

  useEffect(() => {
    if (rejectedDraftRef.current) {
      return;
    }
    if (instructedMach != null && speedMode === "MACH") {
      setMachDraft(formatMachDraft(instructedMach));
    }
  }, [instructedMach, speedMode]);

  const handleDraftChange = (key: InstructionFieldKey, raw: string) => {
    setFieldErrors((prev) => {
      if (prev[key] === undefined) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      if (
        Object.keys(next).length === 0 &&
        machErrorRef.current === undefined
      ) {
        rejectedDraftRef.current = false;
      }
      return next;
    });
    setDrafts((prev) => ({ ...prev, [key]: raw }));
  };

  const handleMachDraftChange = (raw: string) => {
    setMachError(undefined);
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) {
        rejectedDraftRef.current = false;
      }
      return prev;
    });
    setMachDraft(raw);
  };

  const handleSpeedModeChange = (mode: SpeedInstructionMode) => {
    setSpeedMode(mode);
    if (mode === "MACH") {
      setMachDraft((prev) => {
        if (instructedMach != null) {
          return formatMachDraft(instructedMach);
        }
        if (prev.trim() !== "") {
          return prev;
        }
        return DEFAULT_MACH_DRAFT;
      });
    }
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

  const handleMachStepKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    const nextDraft = stepMachDraft(
      machDraft,
      event.key === "ArrowUp" ? 1 : -1
    );
    if (nextDraft === null || nextDraft === machDraft) {
      return;
    }
    event.preventDefault();
    handleMachDraftChange(nextDraft);
  };

  const handleExecute = async () => {
    if (speedMode === "MACH") {
      const errors: InstructionFieldErrors = {};
      const altitude = parseWholeNumberString(drafts.altitude);
      if (!altitude.ok) {
        errors.altitude = WHOLE_NUMBER_ERROR_MESSAGE;
      } else if (!isAtcAltitudeMultipleOf100(altitude.value)) {
        errors.altitude = ATC_ALTITUDE_STEP_ERROR_MESSAGE;
      }

      const heading = parseWholeNumberString(drafts.heading);
      if (!heading.ok) {
        errors.heading = WHOLE_NUMBER_ERROR_MESSAGE;
      } else if (heading.value < 0 || heading.value > 360) {
        errors.heading = HEADING_RANGE_ERROR_MESSAGE;
      }

      const machParsed = parseMachInstructionDraft(machDraft);
      const nextMachError = machParsed.ok ? undefined : machParsed.error;

      if (
        errors.altitude !== undefined ||
        errors.heading !== undefined ||
        !altitude.ok ||
        !heading.ok ||
        !machParsed.ok
      ) {
        setFieldErrors(errors);
        setMachError(nextMachError);
        rejectedDraftRef.current = true;
        return;
      }

      const gsParsed = parseWholeNumberString(drafts.groundSpeed);
      const groundSpeed =
        gsParsed.ok && gsParsed.value >= 0
          ? gsParsed.value
          : Math.max(0, Math.round(instructedVector.groundSpeed));

      const vector = {
        altitude: altitude.value,
        groundSpeed,
        heading: heading.value,
      };
      setFieldErrors({});
      setMachError(undefined);
      setInstructedVector(vector);
      const ok = await sendControlAircraft(
        callsign ?? "",
        vector,
        "MACH",
        machParsed.value
      );
      if (ok && callsign) {
        rejectedDraftRef.current = false;
        setInstructedMach(machParsed.value);
        applyInstructedVectorToRadar(callsign, vector, null, machParsed.value);
      }
      return;
    }

    const parsed = parseInstructionFieldDrafts(drafts);
    if (!parsed.ok) {
      setFieldErrors(parsed.errors);
      setMachError(undefined);
      rejectedDraftRef.current = true;
      return;
    }
    setFieldErrors({});
    setMachError(undefined);
    setInstructedVector(parsed.value);
    const ok = await sendControlAircraft(
      callsign ?? "",
      parsed.value,
      speedMode,
      null
    );
    if (ok && callsign) {
      rejectedDraftRef.current = false;
      setInstructedMach(null);
      applyInstructedVectorToRadar(
        callsign,
        parsed.value,
        speedMode === "IAS" ? parsed.value.groundSpeed : null,
        null
      );
    }
  };

  const speedLabel =
    speedMode === "GS"
      ? "Speed (GS)"
      : speedMode === "IAS"
        ? "Speed (IAS)"
        : "Speed (MACH)";
  const speedUnit = speedMode === "MACH" ? "M" : "kt";
  const speedInputMode = speedMode === "MACH" ? "decimal" : "numeric";

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
      <div className="space-y-4">
        <div
          role="radiogroup"
          aria-label="Speed mode"
          className="flex gap-1 rounded border border-atc-border p-0.5"
        >
          {SPEED_MODES.map(({ mode, label }) => {
            const checked = speedMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => handleSpeedModeChange(mode)}
                className={`flex-1 px-2 py-1 text-xs font-mono rounded ${
                  checked
                    ? "bg-atc-accent text-white"
                    : "text-atc-text-muted hover:text-atc-text"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="group relative">
          <label
            htmlFor="altitude"
            className="block text-xs font-semibold text-atc-text-muted mb-1"
          >
            Altitude
          </label>
          <div className="relative">
            <input
              type="text"
              id="altitude"
              value={drafts.altitude}
              inputMode="numeric"
              onKeyDown={(event) => handleDraftStepKeyDown("altitude", event)}
              onChange={(e) => {
                handleDraftChange("altitude", e.target.value);
              }}
              className="w-full px-3 py-2 bg-atc-surface-elevated border border-atc-border rounded
                         text-atc-text text-sm font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent
                         hover:border-atc-text-muted"
            />
            <span className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs text-atc-text-muted font-mono">
              ft
            </span>
          </div>
          {fieldErrors.altitude && (
            <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
              {fieldErrors.altitude}
            </p>
          )}
        </div>

        <div className="group relative">
          <label
            htmlFor="groundSpeed"
            className="block text-xs font-semibold text-atc-text-muted mb-1"
          >
            {speedLabel}
          </label>
          <div className="relative">
            <input
              type="text"
              id="groundSpeed"
              value={speedMode === "MACH" ? machDraft : drafts.groundSpeed}
              inputMode={speedInputMode}
              onKeyDown={(event) => {
                if (speedMode === "MACH") {
                  handleMachStepKeyDown(event);
                  return;
                }
                handleDraftStepKeyDown("groundSpeed", event);
              }}
              onChange={(e) => {
                if (speedMode === "MACH") {
                  handleMachDraftChange(e.target.value);
                  return;
                }
                handleDraftChange("groundSpeed", e.target.value);
              }}
              className="w-full px-3 py-2 bg-atc-surface-elevated border border-atc-border rounded
                         text-atc-text text-sm font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent
                         hover:border-atc-text-muted"
            />
            <span className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs text-atc-text-muted font-mono">
              {speedUnit}
            </span>
          </div>
          {speedMode === "MACH"
            ? machError && (
                <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
                  {machError}
                </p>
              )
            : fieldErrors.groundSpeed && (
                <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
                  {fieldErrors.groundSpeed}
                </p>
              )}
          {instructedMach != null && (
            <p className="mt-1 text-xs text-atc-text-muted font-mono">
              Active: M{formatMachDraft(instructedMach)}
            </p>
          )}
        </div>

        <div className="group relative">
          <label
            htmlFor="heading"
            className="block text-xs font-semibold text-atc-text-muted mb-1"
          >
            Heading
          </label>
          <div className="relative">
            <input
              type="text"
              id="heading"
              value={drafts.heading}
              inputMode="numeric"
              onKeyDown={(event) => handleDraftStepKeyDown("heading", event)}
              onChange={(e) => {
                handleDraftChange("heading", e.target.value);
              }}
              className="w-full px-3 py-2 bg-atc-surface-elevated border border-atc-border rounded
                         text-atc-text text-sm font-mono placeholder-atc-text-muted
                         focus:outline-none focus:border-atc-accent
                         hover:border-atc-text-muted"
            />
            <span className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs text-atc-text-muted font-mono">
              °
            </span>
          </div>
          {fieldErrors.heading && (
            <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
              {fieldErrors.heading}
            </p>
          )}
        </div>

        <button
          onClick={() => {
            void handleExecute();
          }}
          className="w-full mt-4 px-4 py-3 bg-atc-accent text-white font-bold text-sm
                     rounded-lg border border-transparent
                     transition-colors duration-200
                     hover:bg-atc-accent-hover
                     focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg"
        >
          EXECUTE COMMAND
        </button>
      </div>
    </div>
  );
};

export default ControlAircraft;
