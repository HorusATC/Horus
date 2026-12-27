"use client";
import React from "react";
import {
  useTrackHistoryDisplaySetting,
  TRACK_HISTORY_DOT_COUNT_OPTIONS,
  TRACK_HISTORY_INTERVAL_OPTIONS,
} from "@/context/trackHistoryDisplaySettingContext";

const TrackHistoryDisplaySetting = ({
  embedded = false,
}: {
  embedded?: boolean;
}) => {
  const { trackHistoryDisplaySetting, setTrackHistoryDisplaySetting } =
    useTrackHistoryDisplaySetting();

  const content = (
    <>
      <div className="flex items-center justify-between mb-2">
        <label className="font-bold text-atc-text font-mono tracking-wider text-xs">
          TRACK HISTORY:
        </label>
      </div>
      <div className="flex items-center justify-between mb-2">
        <label
          htmlFor="trackHistoryDotCount"
          className="text-atc-text-muted font-mono text-xs"
        >
          DOTS:
        </label>
        <select
          id="trackHistoryDotCount"
          value={trackHistoryDisplaySetting.count}
          onChange={(e) =>
            setTrackHistoryDisplaySetting((prev) => ({
              ...prev,
              count: Number(e.target.value),
            }))
          }
          className="px-2 py-1 bg-atc-surface-elevated border border-atc-border rounded
                     text-atc-text text-center font-mono text-xs
                     focus:outline-none focus:border-atc-accent"
        >
          {TRACK_HISTORY_DOT_COUNT_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between">
        <label
          htmlFor="trackHistoryIntervalSec"
          className="text-atc-text-muted font-mono text-xs"
        >
          INTERVAL:
        </label>
        <select
          id="trackHistoryIntervalSec"
          value={trackHistoryDisplaySetting.intervalSec}
          onChange={(e) =>
            setTrackHistoryDisplaySetting((prev) => ({
              ...prev,
              intervalSec: Number(e.target.value),
            }))
          }
          className="px-2 py-1 bg-atc-surface-elevated border border-atc-border rounded
                     text-atc-text text-center font-mono text-xs
                     focus:outline-none focus:border-atc-accent"
        >
          {TRACK_HISTORY_INTERVAL_OPTIONS.map((sec) => (
            <option key={sec} value={sec}>
              {sec} s
            </option>
          ))}
        </select>
      </div>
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

export default TrackHistoryDisplaySetting;
