interface GlobalConstants {
  EARTH_RADIUS_KM: number;
  CANVAS_BACKGROUND_COLOR: string;
  WAYPOINT_COLOR: string;
  NAV_AID_COLOR: string;
  LINE_COLOR: string;
  FONT_STYLE_IN_CANVAS: string;

  LOCATION_UPDATE_INTERVAL: number; // 更新間隔（ms）
  /**
   * Abort hanging GET /api/aircraft/location/all so the in-flight poll gate
   * releases and the position-lost banner can appear. Well above local BFF
   * latency (typically under 100 ms) and above one poll interval (1 s); short
   * enough that a stuck TCP connection surfaces within a few seconds.
   */
  LOCATION_FETCH_TIMEOUT_MS: number;
  REFRESH_RATE: number;
}

export const GLOBAL_CONSTANTS: GlobalConstants = {
  EARTH_RADIUS_KM: 6378.1,
  CANVAS_BACKGROUND_COLOR: "#FFFFFF",
  WAYPOINT_COLOR: "#00f",
  NAV_AID_COLOR: "#f00",
  LINE_COLOR: "#000",
  FONT_STYLE_IN_CANVAS: "12px Arial",

  LOCATION_UPDATE_INTERVAL: 1000, // 更新間隔（ms）
  LOCATION_FETCH_TIMEOUT_MS: 5000,
  REFRESH_RATE: 60,
};
