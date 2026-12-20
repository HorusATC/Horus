"use client";

import React, { useEffect, useState } from "react";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import type { AircraftLocationDto } from "@/utility/api/location";
import { postSectorHandoff } from "@/utility/api/sectorHandoff";

const STATUS_POLL_INTERVAL_MS = 3000;

function statusMessage(status: number | undefined, message: string): string {
  if (status === 409) {
    return "Aircraft released from approach control";
  }
  if (status === 404) {
    return "Aircraft not found";
  }
  return message;
}

async function fetchSelectedAircraftFlags(
  callsign: string
): Promise<Pick<AircraftLocationDto, "sectorHandoff" | "towerHandoff"> | null> {
  try {
    const response = await fetch("/api/aircraft/location/all", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const data = (await response.json()) as AircraftLocationDto[];
    const match = data.find((aircraft) => aircraft.callsign === callsign);
    if (!match) {
      return null;
    }
    return {
      sectorHandoff: Boolean(match.sectorHandoff),
      towerHandoff: Boolean(match.towerHandoff),
    };
  } catch {
    return null;
  }
}

const SectorHandoffControl = () => {
  const { callsign } = useSelectedAircraft();
  const [sectorHandoff, setSectorHandoff] = useState(false);
  const [towerHandoff, setTowerHandoff] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setIsSubmitting(false);
    setSectorHandoff(false);
    setTowerHandoff(false);

    if (!callsign || callsign.length < 2) {
      return;
    }

    let cancelled = false;

    const refresh = async () => {
      const flags = await fetchSelectedAircraftFlags(callsign);
      if (cancelled || flags == null) {
        return;
      }
      setSectorHandoff(flags.sectorHandoff);
      setTowerHandoff(flags.towerHandoff);
    };

    void refresh();
    const intervalId = window.setInterval(() => {
      void refresh();
    }, STATUS_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [callsign]);

  const handleSetHandoff = async (handedOff: boolean) => {
    if (!callsign || callsign.length < 2) {
      setError("No aircraft selected");
      return;
    }

    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const result = await postSectorHandoff(callsign, handedOff);
    setIsSubmitting(false);

    if (result.ok) {
      if (typeof result.sectorHandoff === "boolean") {
        setSectorHandoff(result.sectorHandoff);
      }
      setSuccess(handedOff ? "Handed off to sector" : "Sector handoff cleared");
      return;
    }

    setError(statusMessage(result.status, result.message ?? ""));
  };

  if (!callsign || callsign.length < 2) {
    return (
      <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
        <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-3">
          SECTOR HANDOFF
        </h3>
        <p className="text-sm text-atc-text-muted">
          Select aircraft to set sector handoff
        </p>
      </div>
    );
  }

  const towerBlocked = towerHandoff === true;
  const handOffDisabled =
    isSubmitting || towerBlocked || sectorHandoff === true;
  const clearDisabled = isSubmitting || towerBlocked || sectorHandoff === false;

  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-4">
      <h3 className="text-sm font-bold text-atc-text font-mono tracking-wider mb-3">
        SECTOR HANDOFF
      </h3>

      <div className="space-y-4">
        <div
          data-testid="sector-handoff-status"
          className={`inline-flex px-2 py-1 rounded text-xs font-mono font-bold tracking-wider border ${
            sectorHandoff
              ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
              : "bg-atc-surface-elevated text-atc-text-muted border-atc-border"
          }`}
        >
          {sectorHandoff ? "HANDED OFF" : "IN SECTOR"}
        </div>

        {towerBlocked && (
          <p className="text-xs text-atc-text-muted font-mono">
            Tower handoff already released approach control
          </p>
        )}

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => {
              void handleSetHandoff(true);
            }}
            disabled={handOffDisabled}
            className="w-full px-4 py-2 font-bold text-sm
                       rounded-lg border
                       transition-colors duration-200
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:pointer-events-none
                       bg-sky-600 hover:bg-sky-700 focus:ring-sky-500 text-white border-transparent"
          >
            HAND OFF TO SECTOR
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSetHandoff(false);
            }}
            disabled={clearDisabled}
            className="w-full px-4 py-2 font-bold text-sm
                       rounded-lg border
                       transition-colors duration-200
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:pointer-events-none
                       bg-atc-surface-elevated hover:bg-atc-bg text-atc-text border-atc-border hover:border-atc-text-muted focus:ring-atc-text-muted"
          >
            CLEAR HANDOFF
          </button>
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

export default SectorHandoffControl;
