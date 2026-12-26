"use client";
import React, { createContext, useContext, useState, ReactNode } from "react";

interface CompassRoseSettingContextType {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

const CompassRoseSettingContext = createContext<
  CompassRoseSettingContextType | undefined
>(undefined);

export const CompassRoseSettingProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [enabled, setEnabled] = useState(true);

  return (
    <CompassRoseSettingContext.Provider value={{ enabled, setEnabled }}>
      {children}
    </CompassRoseSettingContext.Provider>
  );
};

export const useCompassRoseSetting = () => {
  const context = useContext(CompassRoseSettingContext);
  if (!context) {
    throw new Error(
      "useCompassRoseSetting must be used within a CompassRoseSettingProvider"
    );
  }
  return context;
};
