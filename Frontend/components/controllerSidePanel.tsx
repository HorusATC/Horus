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
 * The flight-plan block is flex-1/min-h-0 so its internal list yields height
 * before the memo inputs are pushed below the visible fold.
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
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="shrink-0 space-y-3">
          <SelectedCallsignDisplay variant="controller" />
          <SelectedAircraftConflictsPanel />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <FlightPlanDisplay />
        </div>
        <div className="shrink-0">
          <InstructionMemo />
        </div>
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
