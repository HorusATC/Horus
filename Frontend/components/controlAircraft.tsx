"use client";
import React, { useEffect, useState } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import { controlAircraft as sendControlAircraft } from "@/utility/api/controlAircraft";
import {
  ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  ATC_ALTITUDE_STEP_FT,
  isAtcAltitudeMultipleOf100,
} from "@/utility/display/atcAltitudeStep";

const ControlAircraft = () => {
  const {
    callsign,
    instructedVector,
    setInstructedVector,
    speedAsIndicatedAirspeed,
    setSpeedAsIndicatedAirspeed,
    applyInstructedVectorToRadar,
  } = useSelectedAircraft();
  const [altitudeError, setAltitudeError] = useState<string | null>(null);

  useEffect(() => {
    setAltitudeError(null);
  }, [callsign]);

  const handleExecute = async () => {
    if (!isAtcAltitudeMultipleOf100(instructedVector.altitude)) {
      setAltitudeError(ATC_ALTITUDE_STEP_ERROR_MESSAGE);
      return;
    }
    setAltitudeError(null);
    const ok = await sendControlAircraft(
      callsign ?? "",
      instructedVector,
      speedAsIndicatedAirspeed
    );
    if (ok && callsign) {
      applyInstructedVectorToRadar(
        callsign,
        instructedVector,
        speedAsIndicatedAirspeed ? instructedVector.groundSpeed : null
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
                type="number"
                id={key}
                placeholder="0"
                value={instructedVector[key]}
                step={key === "altitude" ? ATC_ALTITUDE_STEP_FT : undefined}
                min={key === "altitude" ? 0 : undefined}
                onChange={(e) => {
                  if (key === "altitude") {
                    setAltitudeError(null);
                  }
                  setInstructedVector((prev) => ({
                    ...prev,
                    [key]: parseInt(e.target.value, 10) || 0,
                  }));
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

        {altitudeError && (
          <p className="mt-2 text-xs text-red-400 font-mono" role="alert">
            {altitudeError}
          </p>
        )}
      </div>
    </div>
  );
};

export default ControlAircraft;
