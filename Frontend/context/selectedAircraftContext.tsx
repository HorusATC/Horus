"use client";

import React, {
  createContext,
  useCallback,
  useMemo,
  useRef,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { InstructedVector } from "@/types/instructedVector";
import type { SpeedInstructionMode } from "@/utility/display/machInstructionInput";

type ApplyInstructedVectorHandler = (
  callsign: string,
  instructedVector: InstructedVector,
  indicatedAirspeedKnots: number | null,
  instructedMach?: number | null
) => void;

interface SelectedAircraftGeo {
  latitude: number;
  longitude: number;
  altitude: number;
}

interface SelectedAircraftContextType {
  callsign: string | null;
  setCallsign: (callsign: string | null) => void;
  instructedVector: InstructedVector;
  setInstructedVector: React.Dispatch<React.SetStateAction<InstructedVector>>;
  /** Last-selected aircraft geographic position (for Hold inbound default). */
  selectedGeo: SelectedAircraftGeo | null;
  setSelectedGeo: (geo: SelectedAircraftGeo | null) => void;
  speedMode: SpeedInstructionMode;
  setSpeedMode: React.Dispatch<React.SetStateAction<SpeedInstructionMode>>;
  instructedMach: number | null;
  setInstructedMach: React.Dispatch<React.SetStateAction<number | null>>;
  applyInstructedVectorToRadar: (
    callsign: string,
    instructedVector: InstructedVector,
    indicatedAirspeedKnots: number | null,
    instructedMach?: number | null
  ) => void;
  registerApplyInstructedVectorHandler: (
    handler: ApplyInstructedVectorHandler
  ) => () => void;
}

const DEFAULT_INSTRUCTED_VECTOR: InstructedVector = {
  altitude: 0,
  groundSpeed: 0,
  heading: 0,
};

const SelectedAircraftContext = createContext<
  SelectedAircraftContextType | undefined
>(undefined);

export const SelectedAircraftProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [callsign, setCallsign] = useState<string | null>(null);
  const [instructedVector, setInstructedVector] = useState<InstructedVector>(
    DEFAULT_INSTRUCTED_VECTOR
  );
  const [selectedGeo, setSelectedGeo] = useState<SelectedAircraftGeo | null>(
    null
  );
  const [speedMode, setSpeedMode] = useState<SpeedInstructionMode>("GS");
  const [instructedMach, setInstructedMach] = useState<number | null>(null);

  const applyHandlerRef = useRef<ApplyInstructedVectorHandler | null>(null);

  const applyInstructedVectorToRadar = useCallback(
    (
      c: string,
      v: InstructedVector,
      ias: number | null,
      mach: number | null = null
    ) => {
      applyHandlerRef.current?.(c, v, ias, mach);
    },
    []
  );

  const registerApplyInstructedVectorHandler = useCallback(
    (handler: ApplyInstructedVectorHandler) => {
      applyHandlerRef.current = handler;
      return () => {
        applyHandlerRef.current = null;
      };
    },
    []
  );

  const value = useMemo(
    () => ({
      callsign,
      setCallsign,
      instructedVector,
      setInstructedVector,
      selectedGeo,
      setSelectedGeo,
      speedMode,
      setSpeedMode,
      instructedMach,
      setInstructedMach,
      applyInstructedVectorToRadar,
      registerApplyInstructedVectorHandler,
    }),
    [
      callsign,
      instructedVector,
      selectedGeo,
      speedMode,
      instructedMach,
      applyInstructedVectorToRadar,
      registerApplyInstructedVectorHandler,
    ]
  );

  return (
    <SelectedAircraftContext.Provider value={value}>
      {children}
    </SelectedAircraftContext.Provider>
  );
};

export const useSelectedAircraft = () => {
  const context = useContext(SelectedAircraftContext);
  if (!context) {
    throw new Error(
      "useSelectedAircraft must be used within a SelectedAircraftProvider"
    );
  }
  return context;
};
