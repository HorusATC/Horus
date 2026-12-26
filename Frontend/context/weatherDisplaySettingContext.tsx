"use client";
import React, { createContext, useContext, useState, ReactNode } from "react";

interface WeatherDisplaySettingContextType {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

const WeatherDisplaySettingContext = createContext<
  WeatherDisplaySettingContextType | undefined
>(undefined);

export const WeatherDisplaySettingProvider: React.FC<{
  children: ReactNode;
}> = ({ children }) => {
  const [enabled, setEnabled] = useState(true);

  return (
    <WeatherDisplaySettingContext.Provider value={{ enabled, setEnabled }}>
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
