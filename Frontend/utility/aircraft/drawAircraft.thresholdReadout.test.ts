import { describe, it, expect } from "@jest/globals";
import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import {
  destinationPoint,
  findThresholdDistance,
  type RunwayApproachGeometry,
} from "@/utility/measure/rangeBearing";

/** AIP AD 2.12 survey values (same as rangeBearing / geometry.repro tests). */
const RJTT_16R_THRESHOLD = { latitude: 35.55624167, longitude: 139.77171944 };
const RJTT_16L_THRESHOLD = { latitude: 35.56285278, longitude: 139.78870556 };
const RJTT_22_THRESHOLD = { latitude: 35.56746667, longitude: 139.77711389 };

const RJTT_16R_COURSE = 149.88;
const RJTT_16L_COURSE = 149.88;
const RJTT_22_COURSE = 215.01;
const RJTT_16R_OUTBOUND = RJTT_16R_COURSE + 180;

const RJTT_RUNWAYS: RunwayApproachGeometry[] = [
  {
    airportIcao: "RJTT",
    designator: "16R",
    thresholdLatitude: RJTT_16R_THRESHOLD.latitude,
    thresholdLongitude: RJTT_16R_THRESHOLD.longitude,
    approachCourseHeading: RJTT_16R_COURSE,
    usableForLanding: true,
  },
  {
    airportIcao: "RJTT",
    designator: "34L",
    thresholdLatitude: 35.5366,
    thresholdLongitude: 139.78566944,
    approachCourseHeading: 329.88,
    usableForLanding: true,
  },
  {
    airportIcao: "RJTT",
    designator: "16L",
    thresholdLatitude: RJTT_16L_THRESHOLD.latitude,
    thresholdLongitude: RJTT_16L_THRESHOLD.longitude,
    approachCourseHeading: RJTT_16L_COURSE,
    usableForLanding: true,
  },
  {
    airportIcao: "RJTT",
    designator: "34R",
    thresholdLatitude: 35.54250556,
    thresholdLongitude: 139.80315,
    approachCourseHeading: 329.88,
    usableForLanding: true,
  },
  {
    airportIcao: "RJTT",
    designator: "22",
    thresholdLatitude: RJTT_22_THRESHOLD.latitude,
    thresholdLongitude: RJTT_22_THRESHOLD.longitude,
    approachCourseHeading: RJTT_22_COURSE,
    usableForLanding: true,
  },
];

function aircraftAt(
  geo: { latitude: number; longitude: number },
  opts: {
    heading: number;
    track?: number;
    groundSpeed?: number;
    initialClimb?: boolean;
    instructedHeading?: number;
  }
): Aircraft {
  return new Aircraft(
    "JAL900",
    { x: 500, y: 500, altitude: 800 },
    geo,
    {
      heading: opts.heading,
      groundSpeed: opts.groundSpeed ?? 180,
      verticalSpeed: 1000,
      ...(opts.track !== undefined ? { track: opts.track } : {}),
    },
    {
      heading: opts.instructedHeading ?? opts.heading,
      groundSpeed: opts.groundSpeed ?? 180,
      altitude: 3000,
    },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "CTS",
    "RJCC",
    null,
    "14:30",
    50,
    50,
    0,
    "SID",
    null,
    false,
    opts.initialClimb ?? false,
    false,
    null,
    null,
    null
  );
}

describe("DrawAircraft.thresholdReadoutLine (inbound track gate)", () => {
  it("hides line for 34L departure in 16R corridor (outbound track ~348°)", () => {
    // Observed VAMOS post-handback point: ~0.17 NM outbound on 16R extension,
    // heading ~347.88° (approaching neither 16R course 149.88°).
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 0.17);
    const selected = findThresholdDistance(geo, RJTT_RUNWAYS);
    expect(selected).not.toBeNull();
    expect(selected!.designator).toBe("16R");
    expect(selected!.alongTrackNm).toBeGreaterThan(0);

    const ac = aircraftAt(geo, { heading: 347.88, initialClimb: false });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("hides line when outbound-heading in 16L corridor after 34L departure", () => {
    // Observed post-handback: ~0.03 NM on 16L with heading ~335.88° (≥90° from 149.88).
    const geo = destinationPoint(
      RJTT_16L_THRESHOLD,
      RJTT_16L_COURSE + 180,
      0.05
    );
    const selected = findThresholdDistance(geo, RJTT_RUNWAYS);
    expect(selected).not.toBeNull();
    expect(selected!.designator).toBe("16L");

    const ac = aircraftAt(geo, { heading: 335.88, initialClimb: false });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("hides line when crossing runway 22 corridor outbound relative to 22", () => {
    const geo = destinationPoint(RJTT_22_THRESHOLD, RJTT_22_COURSE + 180, 0.4);
    const selected = findThresholdDistance(geo, RJTT_RUNWAYS);
    expect(selected).not.toBeNull();
    expect(selected!.designator).toBe("22");

    // Eastbound (~106°) is ≥90° from 22 approach course 215.01°.
    const ac = aircraftAt(geo, { heading: 106, initialClimb: false });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("shows 16R line for inbound final on the same corridor", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 8);
    const selected = findThresholdDistance(geo, RJTT_RUNWAYS);
    expect(selected).not.toBeNull();
    expect(selected!.designator).toBe("16R");

    const ac = aircraftAt(geo, {
      heading: RJTT_16R_COURSE,
      groundSpeed: 160,
      initialClimb: false,
    });
    const line = DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS);
    expect(line).not.toBeNull();
    expect(line!).toMatch(/^16R 8\.0NM/);
  });

  it("prefers vector.track over heading for the inbound gate", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 5);
    // Heading outbound (would hide) but track inbound (must show).
    const ac = aircraftAt(geo, {
      heading: RJTT_16R_OUTBOUND,
      track: RJTT_16R_COURSE,
      groundSpeed: 160,
      initialClimb: false,
    });
    const line = DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS);
    expect(line).not.toBeNull();
    expect(line!).toMatch(/^16R /);
  });

  it("does not use instructed heading when track/heading diverge from approach", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 0.17);
    const ac = aircraftAt(geo, {
      heading: 347.88,
      instructedHeading: RJTT_16R_COURSE,
      initialClimb: false,
    });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("hides line during initialClimb even when inbound on final", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 8);
    const ac = aircraftAt(geo, {
      heading: RJTT_16R_COURSE,
      initialClimb: true,
    });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("hides line at exactly 90° from approach course", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 3);
    const ac = aircraftAt(geo, {
      heading: RJTT_16R_COURSE + 90,
      initialClimb: false,
    });
    expect(DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS)).toBeNull();
  });

  it("shows line just under 90° from approach course", () => {
    const geo = destinationPoint(RJTT_16R_THRESHOLD, RJTT_16R_OUTBOUND, 3);
    const ac = aircraftAt(geo, {
      heading: RJTT_16R_COURSE + 89,
      groundSpeed: 160,
      initialClimb: false,
    });
    const line = DrawAircraft.thresholdReadoutLine(ac, RJTT_RUNWAYS);
    expect(line).not.toBeNull();
    expect(line!).toMatch(/^16R /);
  });
});
