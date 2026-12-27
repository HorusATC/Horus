import React from "react";
import RadarCanvas from "@/components/radarCanvas";
import { RouteInfoDisplaySettingProvider } from "@/context/routeInfoDisplaySettingContext";
import { CenterCoordinateProvider } from "@/context/centerCoordinateContext";
import { DisplayRangeProvider } from "@/context/displayRangeContext";
import { VelocityVectorLookaheadProvider } from "@/context/velocityVectorLookaheadContext";
import { RangeRingsSettingProvider } from "@/context/rangeRingsSettingContext";
import { CompassRoseSettingProvider } from "@/context/compassRoseSettingContext";
import { WeatherDisplaySettingProvider } from "@/context/weatherDisplaySettingContext";
import { TrackHistoryDisplaySettingProvider } from "@/context/trackHistoryDisplaySettingContext";
import { RblToolProvider } from "@/context/rblToolContext";
import { DataBlockDisplaySettingProvider } from "@/context/dataBlockDisplaySettingContext";
import { SelectFixModeProvider } from "@/context/selectFixModeContext";
import { SelectedAircraftProvider } from "@/context/selectedAircraftContext";
import ConflictSummaryStrip from "@/components/conflictSummaryStrip";
import AtisPanel from "@/components/atisPanel";
import RadarLeftAlertStack from "@/components/radarLeftAlertStack";
import SeparationViolationAlerts from "@/components/separationViolationAlerts";
import ControllerSidePanel from "@/components/controllerSidePanel";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Controller",
};

export default function ControllerPage() {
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
                            <div className="flex h-screen w-full">
                              <div className="flex min-h-0 w-full min-w-0 flex-1">
                                <div className="relative h-full min-h-0 min-w-0 flex-1">
                                  <ConflictSummaryStrip />
                                  <AtisPanel editable />
                                  <RadarLeftAlertStack includeMsaw />
                                  <SeparationViolationAlerts />
                                  <RadarCanvas />
                                </div>
                                <ControllerSidePanel />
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
