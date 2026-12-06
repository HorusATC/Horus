import React from "react";
import RouteInfoDisplaySetting from "@/components/routeInfoDisplaySetting";
import RadarViewSetting from "@/components/radarViewSetting";
import DataBlockDisplaySetting from "@/components/dataBlockDisplaySetting";
import SelectedCallsignDisplay from "@/components/selectedCallsignDisplay";
import FlightPlanDisplay from "@/components/flightPlanDisplay";
import InstructionMemo from "@/components/instructionMemo";
import SelectedAircraftConflictsPanel from "@/components/selectedAircraftConflictsPanel";

/**
 * Controller right column: one vertical scroll. Settings follow the memo in
 * document order (mt-auto docks them only when the column has spare height).
 * Flight-plan waypoint list uses a capped internal scroll so short viewports
 * keep memo inputs visible without absolutely positioning settings.
 */
export default function ControllerSidePanel() {
  return (
    <div
      data-testid="controller-side-panel"
      className="controlPanel bg-atc-bg border-l border-atc-border text-atc-text
        p-4 flex flex-col min-w-80 max-w-80
        h-full overflow-y-auto overflow-x-hidden
        scrollbar-thin scrollbar-track-atc scrollbar-thumb-atc"
    >
      <div className="space-y-3">
        <SelectedCallsignDisplay variant="controller" />
        <SelectedAircraftConflictsPanel />
        <FlightPlanDisplay />
        <InstructionMemo />
      </div>
      <div id="settingArea" className="mt-auto shrink-0 pt-3 space-y-3">
        <RouteInfoDisplaySetting />
        <div className="flex flex-col space-y-2">
          <RadarViewSetting />
          <DataBlockDisplaySetting />
        </div>
      </div>
    </div>
  );
}
