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
import {
  WEATHER_ALTITUDE_BAND_DEFAULT,
  type WeatherAltitudeBand,
} from "@/utility/radar/weatherAltitudeBand";

interface WeatherDisplaySettingContextType {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  altitudeBand: WeatherAltitudeBand;
  setAltitudeBand: (band: WeatherAltitudeBand) => void;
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
  const [altitudeBand, setAltitudeBand] = useState<WeatherAltitudeBand>(
    WEATHER_ALTITUDE_BAND_DEFAULT
  );
  const [windProfile, setWindProfileState] = useState<WindProfileLevel[]>([]);
  const setWindProfile = useCallback((levels: WindProfileLevel[]) => {
    setWindProfileState((current) =>
      windProfileLevelsEqual(current, levels) ? current : levels
    );
  }, []);

  return (
    <WeatherDisplaySettingContext.Provider
      value={{
        enabled,
        setEnabled,
        altitudeBand,
        setAltitudeBand,
        windProfile,
        setWindProfile,
      }}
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
