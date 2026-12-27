"use client";
import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  ReactNode,
} from "react";
import {
  windProfileLevelsEqual,
  type WindProfileLevel,
} from "@/utility/api/windProfile";

interface WeatherDisplaySettingContextType {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  windProfile: WindProfileLevel[];
  setWindProfile: (levels: WindProfileLevel[]) => void;
}

const WeatherDisplaySettingContext = createContext<
  WeatherDisplaySettingContextType | undefined
>(undefined);

export const WeatherDisplaySettingProvider: React.FC<{
  children: ReactNode;
}> = ({ children }) => {
  const [enabled, setEnabled] = useState(true);
  const [windProfile, setWindProfileState] = useState<WindProfileLevel[]>([]);
  const setWindProfile = useCallback((levels: WindProfileLevel[]) => {
    setWindProfileState((current) =>
      windProfileLevelsEqual(current, levels) ? current : levels
    );
  }, []);

  return (
    <WeatherDisplaySettingContext.Provider
      value={{ enabled, setEnabled, windProfile, setWindProfile }}
    >
      {children}
    </WeatherDisplaySettingContext.Provider>
  );
};

export const useWeatherDisplaySetting = () => {
  const context = useContext(WeatherDisplaySettingContext);
  if (!context) {
    throw new Error(
      "useWeatherDisplaySetting must be used within a WeatherDisplaySettingProvider"
    );
  }
  return context;
};
