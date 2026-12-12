export interface DataBlockDisplaySetting {
  squawk: boolean;
  aircraftType: boolean;
  eta: boolean;
  /** 管制クリアランスメモ行（atcClearance vs 実測）。spec 20260326。 */
  atcClearanceMemo: boolean;
}
