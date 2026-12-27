"use client";

import React from "react";
import { useLocale } from "@/context/localeContext";
import type { ScenarioAircraft } from "@/types/scenario";
import { NumericTextInput } from "@/components/NumericTextInput";
import { numericFieldRules } from "@/utility/input/numericFieldRules";
import { formatSpawnTimeBadge } from "@/utility/flightPlanSetup/scenarioPageUtils";

interface SpawnTimeEditorProps {
  aircraft: ScenarioAircraft | null;
  onUpdate: (callsign: string, spawnTime: number) => void;
}

export function SpawnTimeEditor({ aircraft, onUpdate }: SpawnTimeEditorProps) {
  const { t } = useLocale();
  if (!aircraft) return null;

  const fieldClass =
    "w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]";
  const callsign = aircraft.flightPlan.callsign;
  const spawnTime = aircraft.spawnTime ?? 0;

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
        {t("fps.spawn.title")}
      </h3>
      <p className="mt-1 mb-3 text-sm text-[#6b6256]">
        {t("fps.spawn.helper", { callsign })}
      </p>
      <label>
        <span className="mb-1 block text-xs text-[#6b6256]">
          {t("fps.spawn.label")}
        </span>
        <NumericTextInput
          key={`${callsign}-spawnTime`}
          rule={numericFieldRules.spawnTimeSeconds}
          value={spawnTime}
          onCommit={(value) => onUpdate(callsign, value)}
          aria-label={t("fps.spawn.label")}
          className={fieldClass}
        />
      </label>
      <p className="mt-2 font-[family-name:var(--font-geist-mono)] text-xs text-[#6b6256]">
        {formatSpawnTimeBadge(aircraft.spawnTime)}
      </p>
    </div>
  );
}
