"use client";
import React from "react";
import { useWeatherDisplaySetting } from "@/context/weatherDisplaySettingContext";
import { formatWindProfileLevelLine } from "@/utility/api/weather";

const WeatherDisplaySetting = ({
  embedded = false,
}: {
  embedded?: boolean;
}) => {
  const { enabled, setEnabled, windProfile } = useWeatherDisplaySetting();

  const content = (
    <>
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
      {windProfile.length > 0 ? (
        <div
          data-testid="wind-profile-readout"
          className="font-mono text-atc-text text-xs tracking-wider space-y-0.5 mb-2"
        >
          <div className="font-bold">風プロファイル:</div>
          {windProfile.map((level) => (
            <div
              key={`${level.altitudeFt}-${level.directionDeg}-${level.speedKt}`}
            >
              {formatWindProfileLevelLine(level)}
            </div>
          ))}
        </div>
      ) : null}
    </>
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
