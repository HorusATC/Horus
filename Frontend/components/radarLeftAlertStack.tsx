"use client";

import React from "react";
import MsawAlertBanner from "@/components/msawAlertBanner";
import WeatherAlertBanner from "@/components/weatherAlertBanner";

type RadarLeftAlertStackProps = {
  includeMsaw?: boolean;
};

const RadarLeftAlertStack: React.FC<RadarLeftAlertStackProps> = ({
  includeMsaw = false,
}) => {
  return (
    <div className="pointer-events-none absolute left-3 top-14 z-10 flex max-w-[min(100%-1.5rem,28rem)] flex-col gap-1.5">
      {includeMsaw ? <MsawAlertBanner /> : null}
      <WeatherAlertBanner />
    </div>
  );
};

export default RadarLeftAlertStack;
