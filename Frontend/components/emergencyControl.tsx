"use client";

import React, { useEffect, useState } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import type { EmergencyStatus } from "@/utility/aircraft/aircraftClass";
import { postEmergency } from "@/utility/api/emergency";

const ACTION_BUTTONS: ReadonlyArray<{
  emergency: EmergencyStatus;
  label: string;
  className: string;
}> = [
  {
    emergency: "MAYDAY",
    label: "MAYDAY",
    className:
      "bg-pink-600 hover:bg-pink-700 focus:ring-pink-500 text-white border-transparent",
  },
  {
    emergency: "PAN_PAN",
    label: "PAN PAN",
    className:
      "bg-violet-600 hover:bg-violet-700 focus:ring-violet-500 text-white border-transparent",
  },
  {
    emergency: "NONE",
    label: "CLEAR",
    className:
      "bg-atc-surface-elevated hover:bg-atc-bg text-atc-text border-atc-border hover:border-atc-text-muted focus:ring-atc-text-muted",
  },
];

function statusMessage(status: number | undefined, message: string): string {
  if (status === 409) {
    return message || "Aircraft released from approach control";
  }
  if (status === 404) {
    return message || "Aircraft not found";
  }
  return message;
}

const EmergencyControl = () => {
  const { callsign } = useSelectedAircraft();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setIsSubmitting(false);
  }, [callsign]);

  const handleSetEmergency = async (emergency: EmergencyStatus) => {
    if (!callsign || callsign.length < 2) {
      setError("No aircraft selected");
      return;
    }

    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const result = await postEmergency(callsign, emergency);
    setIsSubmitting(false);

    if (result.ok) {
      const label =
        emergency === "NONE"
          ? "CLEARED"
          : emergency === "PAN_PAN"
            ? "PAN PAN"
            : emergency;
      setSuccess(`Emergency ${label}`);
      return;
    }

    setError(statusMessage(result.status, result.message));
  };

  if (!callsign || callsign.length < 2) {
    return (
      <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
        <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-3">
          EMERGENCY
        </h3>
        <p className="text-sm text-atc-text-muted">
          Select aircraft to set emergency flag
        </p>
      </div>
    );
  }

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
      <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-3">
        EMERGENCY
      </h3>

      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2">
          {ACTION_BUTTONS.map((action) => (
            <button
              key={action.emergency}
              type="button"
              onClick={() => {
                void handleSetEmergency(action.emergency);
              }}
              disabled={isSubmitting}
              className={`w-full px-4 py-2 font-bold text-sm
                         rounded-lg border
                         transition-colors duration-200
                         focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-atc-bg
                         disabled:opacity-50 disabled:pointer-events-none
                         ${action.className}`}
            >
              {action.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-400 font-mono" role="alert">
            {error}
          </p>
        )}

        {success && (
          <p className="text-xs text-green-400 font-mono">{success}</p>
        )}
      </div>
    </div>
  );
};

export default EmergencyControl;
