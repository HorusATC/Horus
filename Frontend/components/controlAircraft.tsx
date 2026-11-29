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

const ControlAircraft = () => {
  const {
    callsign,
    instructedVector,
    setInstructedVector,
    speedAsIndicatedAirspeed,
    setSpeedAsIndicatedAirspeed,
    applyInstructedVectorToRadar,
  } = useSelectedAircraft();
  const [drafts, setDrafts] = useState<InstructionFieldDrafts>(() =>
    draftsFromInstructedVector(instructedVector)
  );
  const [fieldErrors, setFieldErrors] = useState<InstructionFieldErrors>({});
  const rejectedDraftRef = useRef(false);
  const prevCallsignRef = useRef<string | null>(null);

  useEffect(() => {
    const callsignChanged = prevCallsignRef.current !== callsign;
    prevCallsignRef.current = callsign;
    if (callsignChanged) {
      rejectedDraftRef.current = false;
      setFieldErrors({});
      setDrafts(draftsFromInstructedVector(instructedVector));
      return;
    }
    if (!rejectedDraftRef.current) {
      setDrafts(draftsFromInstructedVector(instructedVector));
    }
  }, [callsign, instructedVector]);

  const handleDraftChange = (key: InstructionFieldKey, raw: string) => {
    setFieldErrors((prev) => {
      if (prev[key] === undefined) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      // Keep draft protection until every rejected field has been edited.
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

  const handleExecute = async () => {
    const parsed = parseInstructionFieldDrafts(drafts);
    if (!parsed.ok) {
      setFieldErrors(parsed.errors);
      rejectedDraftRef.current = true;
      return;
    }
    setFieldErrors({});
    setInstructedVector(parsed.value);
    const ok = await sendControlAircraft(
      callsign ?? "",
      parsed.value,
      speedAsIndicatedAirspeed
    );
    if (ok && callsign) {
      rejectedDraftRef.current = false;
      applyInstructedVectorToRadar(
        callsign,
        parsed.value,
        speedAsIndicatedAirspeed ? parsed.value.groundSpeed : null
      );
    }
  };

  const fields = [
    { key: "altitude" as const, label: "Altitude", unit: "ft" },
    {
      key: "groundSpeed" as const,
      label: speedAsIndicatedAirspeed ? "Speed (IAS)" : "Speed (GS)",
      unit: "kts",
    },
    { key: "heading" as const, label: "Heading", unit: "°" },
  ] as const;

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
      <div className="space-y-4">
        <label className="flex items-center gap-2 text-xs text-atc-text-muted">
          <input
            type="checkbox"
            checked={speedAsIndicatedAirspeed}
            onChange={(e) => setSpeedAsIndicatedAirspeed(e.target.checked)}
          />
          Interpret speed as indicated airspeed (no wind)
        </label>

        {fields.map(({ key, label, unit }) => (
          <div key={key} className="group relative">
            <label
              htmlFor={key}
              className="block text-xs font-semibold text-atc-text-muted mb-1"
            >
              {label}
            </label>
            <div className="relative">
              <input
                type="text"
                id={key}
                placeholder="0"
                value={drafts[key]}
                inputMode="numeric"
                onKeyDown={(event) => handleDraftStepKeyDown(key, event)}
                onChange={(e) => {
                  handleDraftChange(key, e.target.value);
                }}
                className="w-full px-3 py-2 bg-atc-surface-elevated border border-atc-border rounded
                           text-atc-text text-sm font-mono placeholder-atc-text-muted
                           focus:outline-none focus:border-atc-accent
                           hover:border-atc-text-muted"
              />
              <span className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs text-atc-text-muted font-mono">
                {unit}
              </span>
            </div>
            {fieldErrors[key] && (
              <p className="mt-1 text-xs text-red-400 font-mono" role="alert">
                {fieldErrors[key]}
              </p>
            )}
          </div>
        ))}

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
