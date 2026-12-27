"use client";

import React from "react";
import { useLocale } from "@/context/localeContext";
import type { ScenarioAircraft, InitialPositionDto } from "@/types/scenario";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";
import { NumericTextInput } from "@/components/NumericTextInput";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

interface InitialPositionEditorProps {
  aircraft: ScenarioAircraft | null;
  onUpdate: (callsign: string, pos: Partial<InitialPositionDto>) => void;
}

export function InitialPositionEditor({
  aircraft,
  onUpdate,
}: InitialPositionEditorProps) {
  const { t } = useLocale();
  if (!aircraft) return null;

  const fieldClass =
    "w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]";
  const pos = aircraft.initialPosition;
  const callsign = aircraft.flightPlan.callsign;

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
        {t("fps.start.title")}
      </h3>
      <p className="mt-1 mb-3 text-sm text-[#6b6256]">
        {t("fps.start.helper", { callsign })}
      </p>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">Lat</span>
          <NumericTextInput
            key={`${callsign}-lat`}
            rule={numericFieldRules.startLatitudeDeg}
            value={pos.latitude}
            onCommit={(latitude) => onUpdate(callsign, { latitude })}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">Lon</span>
          <NumericTextInput
            key={`${callsign}-lon`}
            rule={numericFieldRules.startLongitudeDeg}
            value={pos.longitude}
            onCommit={(longitude) => onUpdate(callsign, { longitude })}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">Alt (ft)</span>
          <NumericTextInput
            key={`${callsign}-alt`}
            rule={numericFieldRules.startAltitudeFt}
            value={pos.altitude}
            format={formatDisplayWholeNumber}
            onCommit={(altitude) => onUpdate(callsign, { altitude })}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">Hdg</span>
          <NumericTextInput
            key={`${callsign}-hdg`}
            rule={numericFieldRules.startHeadingDeg}
            value={pos.heading}
            onCommit={(heading) => onUpdate(callsign, { heading })}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">GS (kt)</span>
          <NumericTextInput
            key={`${callsign}-gs`}
            rule={numericFieldRules.startGroundSpeedKt}
            value={pos.groundSpeed}
            onCommit={(groundSpeed) => onUpdate(callsign, { groundSpeed })}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-[#6b6256]">VS</span>
          <NumericTextInput
            key={`${callsign}-vs`}
            rule={numericFieldRules.startVerticalSpeedFpm}
            value={pos.verticalSpeed}
            onCommit={(verticalSpeed) => onUpdate(callsign, { verticalSpeed })}
            className={fieldClass}
          />
        </label>
      </div>
    </div>
  );
}
