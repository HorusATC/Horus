"use client";

import React from "react";

type PositionDataLostBannerProps = {
  visible: boolean;
};

/**
 * Non-alert status strip for location poll failure.
 * Amber (not STCA red) — feed lost, not a separation violation.
 */
const PositionDataLostBanner: React.FC<PositionDataLostBannerProps> = ({
  visible,
}) => {
  if (!visible) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute bottom-4 left-3 z-10 max-w-[min(100%-1.5rem,22rem)] rounded border border-amber-500/70 bg-atc-surface/90 px-3 py-1.5 text-xs text-amber-200 shadow-sm backdrop-blur-sm"
      aria-live="polite"
      role="status"
      data-testid="position-data-lost-banner"
    >
      <div className="font-medium tracking-wide">POSITION DATA LOST</div>
      <div className="text-atc-text">
        POSITION DATA LOST · SHOWING LAST RECEIVED
      </div>
    </div>
  );
};

export default PositionDataLostBanner;
