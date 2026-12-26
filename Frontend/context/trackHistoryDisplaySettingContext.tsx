"use client";
import React, { createContext, useContext, useState, ReactNode } from "react";
import type { TrackHistoryDisplaySetting } from "@/types/trackHistoryDisplaySetting";
import {
  TRACK_DISPLAY_DOT_COUNT,
  TRACK_DISPLAY_INTERVAL_SEC,
} from "@/utility/aircraft/trackHistoryDisplaySamples";

interface TrackHistoryDisplaySettingContextType {
  trackHistoryDisplaySetting: TrackHistoryDisplaySetting;
  setTrackHistoryDisplaySetting: React.Dispatch<
    React.SetStateAction<TrackHistoryDisplaySetting>
  >;
}

const TrackHistoryDisplaySettingContext = createContext<
  TrackHistoryDisplaySettingContextType | undefined
>(undefined);

export const TRACK_HISTORY_DOT_COUNT_OPTIONS = [
  0, 1, 2, 3, 4, 5, 6, 8,
] as const;
export const TRACK_HISTORY_INTERVAL_OPTIONS = [5, 10, 15, 20, 30] as const;

export const TrackHistoryDisplaySettingProvider: React.FC<{
  children: ReactNode;
}> = ({ children }) => {
  const [trackHistoryDisplaySetting, setTrackHistoryDisplaySetting] =
    useState<TrackHistoryDisplaySetting>({
      count: TRACK_DISPLAY_DOT_COUNT,
      intervalSec: TRACK_DISPLAY_INTERVAL_SEC,
    });

  return (
    <TrackHistoryDisplaySettingContext.Provider
      value={{ trackHistoryDisplaySetting, setTrackHistoryDisplaySetting }}
    >
      {children}
    </TrackHistoryDisplaySettingContext.Provider>
  );
};

export const useTrackHistoryDisplaySetting = () => {
  const context = useContext(TrackHistoryDisplaySettingContext);
  if (!context) {
    throw new Error(
      "useTrackHistoryDisplaySetting must be used within a TrackHistoryDisplaySettingProvider"
    );
  }
  return context;
};
