"use client";

import React, { useEffect, useState } from "react";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { AircraftLocationDto } from "@/utility/api/location";
import {
  buildWeatherAlertBannerContent,
  type WeatherAlertBannerContent,
} from "@/utility/aircraft/weatherAlertBanner";
import type { WeatherAlertTrigger } from "@/utility/aircraft/weatherAlert";

const ROW_TEXT_COLOR: Record<WeatherAlertTrigger, string> = {
  INSIDE: "#cf2222",
  PREDICTED: "#f59e0b",
};

const WeatherAlertBanner: React.FC = () => {
  const [content, setContent] = useState<WeatherAlertBannerContent | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const response = await fetch("/api/aircraft/location/all", {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) {
          return;
        }
        const rows = (await response.json()) as AircraftLocationDto[];
        const next = buildWeatherAlertBannerContent(rows);
        if (!cancelled) {
          setContent(next);
        }
      } catch {
        return;
      }
    };
    void tick();
    const id = setInterval(
      () => void tick(),
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (content == null || content.rows.length === 0) {
    return null;
  }

  const hasInside = content.rows.some((row) => row.trigger === "INSIDE");
  const borderClass = hasInside
    ? "border-atc-danger/70"
    : "border-amber-500/70";

  return (
    <div
      className={`rounded border bg-atc-surface/90 px-3 py-1.5 text-xs text-atc-text shadow-sm backdrop-blur-sm ${borderClass}`}
      aria-live="polite"
      role="status"
    >
      <div className="font-medium">WX</div>
      {content.rows.map((row) => (
        <div
          key={`${row.callsign}:${row.trigger}:${row.intensity}`}
          style={{ color: ROW_TEXT_COLOR[row.trigger] }}
        >
          {row.line}
        </div>
      ))}
      {content.moreCount > 0 ? (
        <div className="text-atc-text-muted">+{content.moreCount} more</div>
      ) : null}
    </div>
  );
};

export default WeatherAlertBanner;
