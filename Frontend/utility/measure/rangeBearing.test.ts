import { describe, it, expect } from "@jest/globals";
import {
  angularDifferenceDeg,
  NM_TO_KM,
  destinationPoint,
  destinationPointKm,
  findThresholdDistance,
  formatDurationMss,
  formatRblLabel,
  formatThresholdReadout,
  formatTrueBearingDeg,
  haversineDistanceKm,
  haversineDistanceNm,
  horizontalCpaSeconds,
  initialBearingDeg,
  initialBearingRad,
  isInApproachCorridor,
  isInboundToApproachCourse,
  projectOntoApproachCorridor,
  timeToDistanceSeconds,
  toRadians,
  type RunwayApproachGeometry,
} from "./rangeBearing";

/** AIP AD 2.12 survey landing threshold (unofficial copy / AirBinder AIRAC 2611). */
const RJTT_16R_THRESHOLD = { latitude: 35.55624167, longitude: 139.77171944 };
const RJAA_16R_THRESHOLD = { latitude: 35.77438889, longitude: 140.36829167 };
const RJTT_APPROACH_COURSE = 149.88;
const RJTT_OUTBOUND = RJTT_APPROACH_COURSE + 180;

const RJTT_RUNWAY: RunwayApproachGeometry = {
  airportIcao: "RJTT",
  designator: "16R",
  thresholdLatitude: RJTT_16R_THRESHOLD.latitude,
  thresholdLongitude: RJTT_16R_THRESHOLD.longitude,
  approachCourseHeading: RJTT_APPROACH_COURSE,
  usableForLanding: true,
};

const KM_PER_DEGREE_AT_EARTH_RADIUS = (6378.1 * Math.PI) / 180;

describe("rangeBearing unit constants and radian helpers", () => {
  it("1 NM is exactly 1.852 km", () => {
    expect(NM_TO_KM).toBe(1.852);
  });

  it("converts degrees to radians", () => {
    expect(toRadians(0)).toBe(0);
    expect(toRadians(180)).toBeCloseTo(Math.PI, 12);
    expect(toRadians(-90)).toBeCloseTo(-Math.PI / 2, 12);
  });
});

describe("rangeBearing kilometre variants", () => {
  it("one degree of latitude is R·π/180 km", () => {
    const km = haversineDistanceKm(
      { latitude: 0, longitude: 0 },
      { latitude: 1, longitude: 0 }
    );
    expect(km).toBeCloseTo(KM_PER_DEGREE_AT_EARTH_RADIUS, 9);
  });

  it("km and NM distances differ only by NM_TO_KM", () => {
    const km = haversineDistanceKm(RJTT_16R_THRESHOLD, RJAA_16R_THRESHOLD);
    const nm = haversineDistanceNm(RJTT_16R_THRESHOLD, RJAA_16R_THRESHOLD);
    expect(km).toBeCloseTo(nm * NM_TO_KM, 9);
  });

  it("initialBearingRad keeps the sign: east +π/2, west −π/2, north 0, south π", () => {
    const origin = { latitude: 0, longitude: 0 };
    expect(
      initialBearingRad(origin, { latitude: 0, longitude: 1 })
    ).toBeCloseTo(Math.PI / 2, 12);
    expect(
      initialBearingRad(origin, { latitude: 0, longitude: -1 })
    ).toBeCloseTo(-Math.PI / 2, 12);
    expect(
      initialBearingRad(origin, { latitude: 1, longitude: 0 })
    ).toBeCloseTo(0, 12);
    expect(
      initialBearingRad(origin, { latitude: -1, longitude: 0 })
    ).toBeCloseTo(Math.PI, 12);
  });

  it("destinationPointKm moves one degree east along the equator", () => {
    const point = destinationPointKm(
      { latitude: 0, longitude: 0 },
      Math.PI / 2,
      KM_PER_DEGREE_AT_EARTH_RADIUS
    );
    expect(point.latitude).toBeCloseTo(0, 9);
    expect(point.longitude).toBeCloseTo(1, 9);
  });

  it("destinationPointKm round-trips with haversineDistanceKm and bearing", () => {
    const from = { latitude: 35.5, longitude: 139.8 };
    const point = destinationPointKm(from, toRadians(70), 123.4);
    expect(haversineDistanceKm(from, point)).toBeCloseTo(123.4, 9);
    expect(initialBearingDeg(from, point)).toBeCloseTo(70, 9);
  });
});

describe("rangeBearing haversine / bearing (spec numeric cases)", () => {
  it("distance/bearing 1: 8 NM at outbound from RJTT 16R threshold", () => {
    const point = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 8);
    expect(point.latitude).toBeCloseTo(35.6713379435, 7);
    expect(point.longitude).toBeCloseTo(139.6895052175, 7);
    expect(haversineDistanceNm(RJTT_16R_THRESHOLD, point)).toBeCloseTo(8.0, 3);
    expect(initialBearingDeg(RJTT_16R_THRESHOLD, point)).toBeCloseTo(
      RJTT_OUTBOUND,
      2
    );
    expect(initialBearingDeg(point, RJTT_16R_THRESHOLD)).toBeCloseTo(
      149.832125,
      2
    );
  });

  it("distance/bearing 2: RJTT 16R threshold to RJAA 16R threshold", () => {
    expect(
      haversineDistanceNm(RJTT_16R_THRESHOLD, RJAA_16R_THRESHOLD)
    ).toBeCloseTo(31.94743, 3);
    expect(
      initialBearingDeg(RJTT_16R_THRESHOLD, RJAA_16R_THRESHOLD)
    ).toBeCloseTo(65.594366, 2);
    expect(
      initialBearingDeg(RJAA_16R_THRESHOLD, RJTT_16R_THRESHOLD)
    ).toBeCloseTo(245.942199, 2);
  });
});

describe("rangeBearing time / format", () => {
  it("matches arrival-time cases from the spec", () => {
    expect(timeToDistanceSeconds(8.0, 160)).toBeCloseTo(180.0, 1);
    expect(formatDurationMss(180)).toBe("3:00");
    expect(timeToDistanceSeconds(5.0, 180)).toBeCloseTo(100.0, 1);
    expect(formatDurationMss(100)).toBe("1:40");
    expect(timeToDistanceSeconds(10.0, 240)).toBeCloseTo(150.0, 1);
    expect(formatDurationMss(150)).toBe("2:30");
    expect(timeToDistanceSeconds(1.0, 140)).toBeCloseTo(25.714286, 1);
    expect(formatDurationMss(25.714286)).toBe("0:26");
    expect(timeToDistanceSeconds(8.0, 0)).toBeNull();
    expect(timeToDistanceSeconds(200.0, 100)).toBeNull();
  });

  it("formats threshold and RBL labels", () => {
    expect(formatThresholdReadout("16R", 8.2, 180)).toBe("16R 8.2NM 3:00");
    expect(formatThresholdReadout("16R", 8.2, null)).toBe("16R 8.2NM");
    expect(formatTrueBearingDeg(87)).toBe("087T");
    expect(formatRblLabel(12.4, 87, null)).toBe("12.4NM 087T");
    expect(formatRblLabel(12.4, 87, 100)).toBe("12.4NM 087T 1:40");
  });
});

describe("rangeBearing approach corridor", () => {
  it("includes along-track 8 NM / cross-track 0", () => {
    const point = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 8);
    expect(
      isInApproachCorridor(point, RJTT_16R_THRESHOLD, RJTT_APPROACH_COURSE)
    ).toBe(true);
    const proj = projectOntoApproachCorridor(
      point,
      RJTT_16R_THRESHOLD,
      RJTT_APPROACH_COURSE
    );
    expect(proj.alongTrackNm).toBeCloseTo(8.0, 3);
    expect(Math.abs(proj.crossTrackNm)).toBeLessThan(0.001);
  });

  it("excludes along-track 8 NM / cross-track 2 NM", () => {
    const bearingDiffDeg = (Math.atan2(2, 8) * 180) / Math.PI;
    const slantNm = Math.hypot(8, 2);
    const offset = destinationPoint(
      RJTT_16R_THRESHOLD,
      RJTT_OUTBOUND + bearingDiffDeg,
      slantNm
    );
    const proj = projectOntoApproachCorridor(
      offset,
      RJTT_16R_THRESHOLD,
      RJTT_APPROACH_COURSE
    );
    expect(proj.alongTrackNm).toBeCloseTo(8.0, 2);
    expect(Math.abs(proj.crossTrackNm)).toBeCloseTo(2.0, 2);
    expect(proj.inCorridor).toBe(false);
  });

  it("excludes points inside the threshold (departure side)", () => {
    const inside = destinationPoint(
      RJTT_16R_THRESHOLD,
      RJTT_APPROACH_COURSE,
      1
    );
    expect(
      isInApproachCorridor(inside, RJTT_16R_THRESHOLD, RJTT_APPROACH_COURSE)
    ).toBe(false);
  });

  it("includes along-track 10.0 NM exactly and excludes beyond", () => {
    const at10 = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 10);
    expect(
      isInApproachCorridor(at10, RJTT_16R_THRESHOLD, RJTT_APPROACH_COURSE)
    ).toBe(true);
    const beyond = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 10.01);
    expect(
      isInApproachCorridor(beyond, RJTT_16R_THRESHOLD, RJTT_APPROACH_COURSE)
    ).toBe(false);
  });

  it("includes cross-track 1.0 NM exactly", () => {
    const bearingDiffDeg = (Math.atan2(1, 8) * 180) / Math.PI;
    const slantNm = Math.hypot(8, 1);
    const atEdge = destinationPoint(
      RJTT_16R_THRESHOLD,
      RJTT_OUTBOUND + bearingDiffDeg,
      slantNm
    );
    const proj = projectOntoApproachCorridor(
      atEdge,
      RJTT_16R_THRESHOLD,
      RJTT_APPROACH_COURSE
    );
    expect(Math.abs(proj.crossTrackNm)).toBeCloseTo(1.0, 2);
    expect(proj.inCorridor).toBe(true);
  });

  it("findThresholdDistance returns designator and distance", () => {
    const point = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 8);
    const result = findThresholdDistance(point, [RJTT_RUNWAY]);
    expect(result).not.toBeNull();
    expect(result!.designator).toBe("16R");
    expect(result!.alongTrackNm).toBeCloseTo(8.0, 3);
  });

  it("findThresholdDistance skips ends not usable for landing", () => {
    const point = destinationPoint(RJTT_16R_THRESHOLD, RJTT_OUTBOUND, 8);
    const noLanding: RunwayApproachGeometry = {
      ...RJTT_RUNWAY,
      usableForLanding: false,
    };
    expect(findThresholdDistance(point, [noLanding])).toBeNull();
  });
});

describe("rangeBearing inbound approach course (display gate)", () => {
  it("angularDifferenceDeg wraps across 360", () => {
    expect(angularDifferenceDeg(10, 350)).toBeCloseTo(20, 6);
    expect(angularDifferenceDeg(0, 180)).toBeCloseTo(180, 6);
    expect(angularDifferenceDeg(149.88, 329.88)).toBeCloseTo(180, 6);
  });

  it("isInboundToApproachCourse is true only under 90°", () => {
    expect(isInboundToApproachCourse(149.88, 149.88)).toBe(true);
    expect(isInboundToApproachCourse(149.88 + 89, 149.88)).toBe(true);
    expect(isInboundToApproachCourse(149.88 + 90, 149.88)).toBe(false);
    expect(isInboundToApproachCourse(329.88, 149.88)).toBe(false);
    expect(isInboundToApproachCourse(347.88, 149.88)).toBe(false);
  });
});

describe("rangeBearing CPA", () => {
  it("head-on pair at 10 NM / 180 kt each closes in 100 s", () => {
    const aPos = RJTT_16R_THRESHOLD;
    const bPos = destinationPoint(aPos, 90, 10);
    expect(bPos.latitude).toBeCloseTo(35.5560690224, 7);
    expect(bPos.longitude).toBeCloseTo(139.9762178943, 7);
    expect(haversineDistanceNm(aPos, bPos)).toBeCloseTo(10.0, 3);
    expect(initialBearingDeg(aPos, bPos)).toBeCloseTo(90.0, 2);
    const cpa = horizontalCpaSeconds(
      aPos,
      { headingDeg: 90, groundSpeedKt: 180 },
      bPos,
      { headingDeg: 270, groundSpeedKt: 180 }
    );
    expect(cpa).not.toBeNull();
    expect(cpa!).toBeCloseTo(100, 1);
  });

  it("same headings yield no CPA time", () => {
    const aPos = RJTT_16R_THRESHOLD;
    const bPos = destinationPoint(aPos, 90, 10);
    expect(
      horizontalCpaSeconds(aPos, { headingDeg: 90, groundSpeedKt: 180 }, bPos, {
        headingDeg: 90,
        groundSpeedKt: 180,
      })
    ).toBeNull();
  });
});
