"use client";
import React from "react";
import { useWeatherDisplaySetting } from "@/context/weatherDisplaySettingContext";
import { formatWindProfileLevelLine } from "@/utility/api/weather";
import {
  WEATHER_ALTITUDE_BANDS,
  WEATHER_ALTITUDE_BAND_LABELS,
  type WeatherAltitudeBand,
} from "@/utility/radar/weatherAltitudeBand";

const WeatherDisplaySetting = ({
  embedded = false,
}: {
  embedded?: boolean;
}) => {
  const { enabled, setEnabled, altitudeBand, setAltitudeBand, windProfile } =
    useWeatherDisplaySetting();

  const content = (
    <>
      <div className="flex items-center justify-between mb-2">
        <label className="font-bold text-atc-text font-mono tracking-wider text-xs">
          WEATHER CELLS:
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
          />
          <span className="text-atc-text text-xs">SHOW</span>
        </label>
      </div>
      {enabled ? (
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="weatherAltitudeBand"
            className="text-atc-text-muted font-mono text-xs"
          >
            ALTITUDE BAND:
          </label>
          <select
            id="weatherAltitudeBand"
            value={altitudeBand}
            onChange={(e) =>
              setAltitudeBand(e.target.value as WeatherAltitudeBand)
            }
            className="px-2 py-1 bg-atc-surface-elevated border border-atc-border rounded
                       text-atc-text text-center font-mono text-xs
                       focus:outline-none focus:border-atc-accent"
          >
            {WEATHER_ALTITUDE_BANDS.map((band) => (
              <option key={band} value={band}>
                {WEATHER_ALTITUDE_BAND_LABELS[band]}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {windProfile.length > 0 ? (
        <div
          data-testid="wind-profile-readout"
          className="font-mono text-atc-text text-xs tracking-wider space-y-0.5 mb-2"
        >
          <div className="font-bold">WIND PROFILE:</div>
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
