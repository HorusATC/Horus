import React from "react";
import RadarCanvas from "@/components/radarCanvas";
import { RouteInfoDisplaySettingProvider } from "@/context/routeInfoDisplaySettingContext";
import RouteInfoDisplaySetting from "@/components/routeInfoDisplaySetting";
import { CenterCoordinateProvider } from "@/context/centerCoordinateContext";
import { DisplayRangeProvider } from "@/context/displayRangeContext";
import { VelocityVectorLookaheadProvider } from "@/context/velocityVectorLookaheadContext";
import { RangeRingsSettingProvider } from "@/context/rangeRingsSettingContext";
import { CompassRoseSettingProvider } from "@/context/compassRoseSettingContext";
import { WeatherDisplaySettingProvider } from "@/context/weatherDisplaySettingContext";
import { TrackHistoryDisplaySettingProvider } from "@/context/trackHistoryDisplaySettingContext";
import { RblToolProvider } from "@/context/rblToolContext";
import RadarViewSetting from "@/components/radarViewSetting";
import { DataBlockDisplaySettingProvider } from "@/context/dataBlockDisplaySettingContext";
import DataBlockDisplaySetting from "@/components/dataBlockDisplaySetting";
import ControlAircraft from "@/components/controlAircraft";
import SquawkControl from "@/components/squawkControl";
import EmergencyControl from "@/components/emergencyControl";
import SectorHandoffControl from "@/components/sectorHandoffControl";
import { SelectFixModeProvider } from "@/context/selectFixModeContext";
import { SelectedAircraftProvider } from "@/context/selectedAircraftContext";
import SelectFixMode from "@/components/selectFixMode";
import SelectedCallsignDisplay from "@/components/selectedCallsignDisplay";
import FlightPlanControl from "@/components/flightPlanControl";
import ProcedureAssignControl from "@/components/procedureAssignControl";
import FlightPlanDisplay from "@/components/flightPlanDisplay";
import AltitudeConstraintControl from "@/components/altitudeConstraintControl";
import SimulationControlButtons from "@/components/simulationControlButtons";
import ScheduledSpawnsPanel from "@/components/scheduledSpawnsPanel";
import AutoSpawnPanel from "@/components/autoSpawnPanel";
import SessionRecordingPanel from "@/components/sessionRecordingPanel";
import WeatherCellsPanel from "@/components/weatherCellsPanel";
import WindProfilePanel from "@/components/windProfilePanel";
import ConflictSummaryStrip from "@/components/conflictSummaryStrip";
import AtisPanel from "@/components/atisPanel";
import RadarLeftAlertStack from "@/components/radarLeftAlertStack";
import SeparationViolationAlerts from "@/components/separationViolationAlerts";
import SelectedAircraftConflictsPanel from "@/components/selectedAircraftConflictsPanel";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operator",
};

export default function OperatorPage() {
  return (
    <RouteInfoDisplaySettingProvider>
      <CenterCoordinateProvider>
        <DisplayRangeProvider>
          <VelocityVectorLookaheadProvider>
            <RangeRingsSettingProvider>
              <CompassRoseSettingProvider>
                <WeatherDisplaySettingProvider>
                  <TrackHistoryDisplaySettingProvider>
                    <RblToolProvider>
                      <DataBlockDisplaySettingProvider>
                        <SelectFixModeProvider>
                          <SelectedAircraftProvider>
                            <div className="flex h-screen w-full overflow-hidden">
                              <div className="flex h-full min-h-0 w-full min-w-0 flex-1">
                                <div className="relative h-full min-h-0 min-w-0 flex-1">
                                  <ConflictSummaryStrip />
                                  <AtisPanel editable={false} />
                                  <RadarLeftAlertStack />
                                  <SeparationViolationAlerts />
                                  <RadarCanvas />
                                </div>
                                <div
                                  className="controlPanel bg-atc-bg border-l border-atc-border text-atc-text
                                  p-3 flex flex-col min-w-80 max-w-80
                                  h-full overflow-y-auto overflow-x-hidden
                                  scrollbar-thin scrollbar-track-atc scrollbar-thumb-atc"
                                >
                                  <SelectedCallsignDisplay variant="operator" />
                                  <SelectedAircraftConflictsPanel />

                                  {/* Scrollable Content */}
                                  <div className="flex-1 space-y-4 min-h-0">
                                    <ControlAircraft />
                                    <SquawkControl />
                                    <EmergencyControl />
                                    <SectorHandoffControl />
                                    <SelectFixMode />
                                    <ProcedureAssignControl />
                                    <FlightPlanDisplay />
                                    <AltitudeConstraintControl />
                                    <FlightPlanControl />

                                    {/* Settings Area */}
                                    <div className="space-y-3">
                                      <RouteInfoDisplaySetting />
                                      <RadarViewSetting />
                                      <DataBlockDisplaySetting variant="operator" />

                                      {/* Control Buttons */}
                                      <SimulationControlButtons />
                                      <ScheduledSpawnsPanel />
                                      <AutoSpawnPanel />
                                      <SessionRecordingPanel />
                                      <WeatherCellsPanel />
                                      <WindProfilePanel />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </SelectedAircraftProvider>
                        </SelectFixModeProvider>
                      </DataBlockDisplaySettingProvider>
                    </RblToolProvider>
                  </TrackHistoryDisplaySettingProvider>
                </WeatherDisplaySettingProvider>
              </CompassRoseSettingProvider>
            </RangeRingsSettingProvider>
          </VelocityVectorLookaheadProvider>
        </DisplayRangeProvider>
      </CenterCoordinateProvider>
    </RouteInfoDisplaySettingProvider>
  );
}
