"use client";

import React, { useCallback, useState } from "react";
import { useLocale } from "@/context/localeContext";
import {
  errorStatus,
  type SetupStatus,
} from "@/utility/flightPlanSetup/setupStatus";
import { AirportCombobox } from "./AirportCombobox";
import type { AirportOption } from "./airportOption";

export type NewAircraftDraft = {
  callsign: string;
  departureAirport: string;
  arrivalAirport: string;
};

interface AddAircraftFormProps {
  existingCallsigns: string[];
  airports: readonly AirportOption[];
  onSubmit: (draft: NewAircraftDraft) => void;
  onCancel?: () => void;
  onStatus?: (status: SetupStatus | null) => void;
}

export function AddAircraftForm({
  existingCallsigns,
  airports,
  onSubmit,
  onCancel,
  onStatus,
}: AddAircraftFormProps) {
  const { t } = useLocale();
  const [callsign, setCallsign] = useState("");
  const [departureAirport, setDepartureAirport] = useState("");
  const [arrivalAirport, setArrivalAirport] = useState("");

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const cs = callsign.trim().toUpperCase();
      if (!cs || !departureAirport || !arrivalAirport) {
        onStatus?.(errorStatus(t("fps.add.error.required")));
        return;
      }
      if (departureAirport === arrivalAirport) {
        onStatus?.(errorStatus(t("fps.add.error.odDiffer")));
        return;
      }
      if (existingCallsigns.includes(cs)) {
        onStatus?.(
          errorStatus(t("fps.add.error.callsignExists", { callsign: cs }))
        );
        return;
      }
      onSubmit({
        callsign: cs,
        departureAirport,
        arrivalAirport,
      });
    },
    [
      arrivalAirport,
      callsign,
      departureAirport,
      existingCallsigns,
      onStatus,
      onSubmit,
      t,
    ]
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
          {t("fps.add.title")}
        </h2>
        <p className="mt-1 text-sm text-[#6b6256]">{t("fps.add.helper")}</p>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs text-[#6b6256]">
          {t("fps.add.callsign")}
        </span>
        <input
          type="text"
          value={callsign}
          onChange={(event) => setCallsign(event.target.value.toUpperCase())}
          placeholder="JAL101"
          maxLength={8}
          className="w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 font-[family-name:var(--font-geist-mono)] text-sm text-[#1c1915] outline-none focus:border-[#c2410c]"
        />
      </label>
      <AirportCombobox
        label={t("fps.add.origin")}
        airports={airports}
        value={departureAirport}
        onChange={setDepartureAirport}
      />
      <AirportCombobox
        label={t("fps.add.destination")}
        airports={airports}
        value={arrivalAirport}
        onChange={setArrivalAirport}
      />
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded-full bg-[#1c1915] px-4 py-2 text-sm font-semibold text-[#f4efe4] hover:bg-[#3f3830]"
        >
          {t("fps.add.place")}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-sm text-[#6b6256] hover:text-[#1c1915]"
          >
            {t("fps.add.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
