"use client";
import React from "react";
import { useWeatherDisplaySetting } from "@/context/weatherDisplaySettingContext";

const WeatherDisplaySetting = ({
  embedded = false,
}: {
  embedded?: boolean;
}) => {
  const { enabled, setEnabled } = useWeatherDisplaySetting();

  const content = (
    <div className="flex items-center justify-between mb-2">
      <label className="font-bold text-atc-text font-mono tracking-wider text-xs">
        気象セル:
      </label>
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
        />
        <span className="text-atc-text text-xs">表示</span>
      </label>
    </div>
  );

  if (embedded) {
    return content;
  }
  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-3 mb-3">
      {content}
    </div>
  );
};

export default WeatherDisplaySetting;
