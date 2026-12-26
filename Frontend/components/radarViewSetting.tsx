"use client";
import React, { useState } from "react";
import CollapsiblePanel from "@/components/ui/collapsiblePanel";
import SectorSelector from "@/components/sectorSelector";
import DisplayRangeSetting from "@/components/displayRangeSetting";
import RangeRingsSetting from "@/components/rangeRingsSetting";
import CompassRoseSetting from "@/components/compassRoseSetting";
import WeatherDisplaySetting from "@/components/weatherDisplaySetting";
import TrackHistoryDisplaySetting from "@/components/trackHistoryDisplaySetting";
import RblToolSetting from "@/components/rblToolSetting";
import VelocityVectorLookaheadSetting from "@/components/velocityVectorLookaheadSetting";
import { useDisplayRange } from "@/context/displayRangeContext";
import { useRangeRingsSetting } from "@/context/rangeRingsSettingContext";
import { useCompassRoseSetting } from "@/context/compassRoseSettingContext";
import { useWeatherDisplaySetting } from "@/context/weatherDisplaySettingContext";
import { useTrackHistoryDisplaySetting } from "@/context/trackHistoryDisplaySettingContext";
import { useRblTool } from "@/context/rblToolContext";
import { useVelocityVectorLookahead } from "@/context/velocityVectorLookaheadContext";

const RadarViewSetting = () => {
  // Label only until the user picks a sector; initial radar center is RJTT (see CenterCoordinateProvider).
  const [selectedSector, setSelectedSector] = useState("RJTT");
  const { displayRange } = useDisplayRange();
  const { rangeRingsSetting } = useRangeRingsSetting();
  const { enabled: compassRoseEnabled } = useCompassRoseSetting();
  const { enabled: weatherDisplayEnabled } = useWeatherDisplaySetting();
  const { trackHistoryDisplaySetting } = useTrackHistoryDisplaySetting();
  const { toolEnabled: rblToolEnabled } = useRblTool();
  const { durationMinutes } = useVelocityVectorLookahead();

  const rangeSummary = rangeRingsSetting.enabled
    ? `${rangeRingsSetting.intervalNm}NM`
    : "オフ";
  const compassSummary = compassRoseEnabled ? "方位オン" : "方位オフ";
  const weatherSummary = weatherDisplayEnabled ? "気象オン" : "気象オフ";
  const rblSummary = rblToolEnabled ? "RBLオン" : "RBLオフ";
  const trackSummary = `${trackHistoryDisplaySetting.count}点/${trackHistoryDisplaySetting.intervalSec}秒`;
  const summary = `${selectedSector}, ${displayRange.range}km, レンジ${rangeSummary}, ${compassSummary}, ${weatherSummary}, 履歴${trackSummary}, 予測時間${durationMinutes}分, ${rblSummary}`;

  return (
    <CollapsiblePanel title="レーダー表示" summary={summary}>
      <div className="space-y-3">
        <SectorSelector
          embedded
          value={selectedSector}
          onChange={setSelectedSector}
        />
        <DisplayRangeSetting embedded />
        <VelocityVectorLookaheadSetting embedded />
        <RangeRingsSetting embedded />
        <CompassRoseSetting embedded />
        <WeatherDisplaySetting embedded />
        <TrackHistoryDisplaySetting embedded />
        <RblToolSetting embedded />
      </div>
    </CollapsiblePanel>
  );
};

export default RadarViewSetting;
