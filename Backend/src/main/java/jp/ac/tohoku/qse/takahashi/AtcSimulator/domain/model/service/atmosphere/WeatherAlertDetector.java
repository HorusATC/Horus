package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.NAUTICAL_MILES_TO_KM;

import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.MathUtils;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils;

public class WeatherAlertDetector {

    static final double PREDICTION_HORIZON_SECONDS = 120.0;
    static final double DEFAULT_BASE_ALTITUDE_FT = 0.0;
    static final double DEFAULT_TOP_ALTITUDE_FT = 60000.0;
    private static final double STATIONARY_SPEED_NM_PER_SEC = 1e-12;
    private static final double VERTICAL_RATE_EPSILON_FT_PER_SEC = 1e-9;

    private final WeatherCellProvider weatherCellProvider;

    public WeatherAlertDetector(WeatherCellProvider weatherCellProvider) {
        this.weatherCellProvider = weatherCellProvider;
    }

    public WeatherAlert detectAlert(Aircraft aircraft) {
        if (aircraft == null) {
            return null;
        }
        List<WeatherCell> cells = weatherCellProvider.currentCells();
        if (cells == null || cells.isEmpty()) {
            return null;
        }

        AircraftPosition position = aircraft.getAircraftPosition();
        AircraftVector vector = aircraft.getAircraftVector();
        double altitudeFt = position.altitude.toDouble();
        double groundSpeedKt = vector.groundSpeed.toDouble();
        double trackDeg = vector.motionDirectionDeg();
        double verticalSpeedFpm = vector.verticalSpeed.toDouble();

        WeatherAlertCandidate best = null;
        for (int index = 0; index < cells.size(); index++) {
            WeatherCell cell = cells.get(index);
            if (!isAlertingIntensity(cell.intensity())) {
                continue;
            }
            WeatherAlertCandidate candidate = evaluateCell(
                    cell, index, position, altitudeFt, groundSpeedKt, trackDeg, verticalSpeedFpm);
            if (candidate == null) {
                continue;
            }
            if (best == null || candidate.outranks(best)) {
                best = candidate;
            }
        }
        return best == null ? null : best.alert();
    }

    private static boolean isAlertingIntensity(WeatherCellIntensity intensity) {
        return intensity == WeatherCellIntensity.MODERATE
                || intensity == WeatherCellIntensity.HEAVY
                || intensity == WeatherCellIntensity.EXTREME;
    }

    private static WeatherAlertCandidate evaluateCell(
            WeatherCell cell,
            int scenarioIndex,
            AircraftPosition position,
            double altitudeFt,
            double groundSpeedKt,
            double trackDeg,
            double verticalSpeedFpm) {
        double baseFt = cell.baseAltitudeFt() == null
                ? DEFAULT_BASE_ALTITUDE_FT
                : cell.baseAltitudeFt().doubleValue();
        double topFt = cell.topAltitudeFt() == null
                ? DEFAULT_TOP_ALTITUDE_FT
                : cell.topAltitudeFt().doubleValue();
        double inclusiveRadiusNm = cell.radiusNm() + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM;

        AircraftPosition cellCenter = new AircraftPosition(
                new Latitude(cell.latitude()),
                new Longitude(cell.longitude()),
                new Altitude(0.0));
        double horizontalDistanceNm = GeodeticUtils.calculateHorizontalDistance(position, cellCenter);
        boolean currentlyInsideHorizontally = horizontalDistanceNm <= inclusiveRadiusNm;
        boolean currentlyInsideAltitude = altitudeFt >= baseFt && altitudeFt <= topFt;

        if (currentlyInsideHorizontally && currentlyInsideAltitude) {
            return WeatherAlertCandidate.inside(cell.intensity(), scenarioIndex);
        }

        Double entrySeconds = earliestSimultaneousEntrySeconds(
                position,
                cell,
                inclusiveRadiusNm,
                baseFt,
                topFt,
                groundSpeedKt,
                trackDeg,
                verticalSpeedFpm);
        if (entrySeconds == null) {
            return null;
        }
        if (entrySeconds <= 0.0) {
            return WeatherAlertCandidate.inside(cell.intensity(), scenarioIndex);
        }
        return WeatherAlertCandidate.predicted(cell.intensity(), scenarioIndex, entrySeconds);
    }

    private static Double earliestSimultaneousEntrySeconds(
            AircraftPosition position,
            WeatherCell cell,
            double inclusiveRadiusNm,
            double baseFt,
            double topFt,
            double groundSpeedKt,
            double trackDeg,
            double verticalSpeedFpm) {
        double[] cellOffsetNm = planarOffsetNm(
                position.latitude.toDouble(),
                position.longitude.toDouble(),
                cell.latitude(),
                cell.longitude());
        double trackRad = MathUtils.toRadians(trackDeg);
        double speedNmPerSec = groundSpeedKt / 3600.0;
        double vx = speedNmPerSec * Math.sin(trackRad);
        double vy = speedNmPerSec * Math.cos(trackRad);
        double relVx = vx;
        double relVy = vy;
        if (cell.driftSpeedKt() != null
                && cell.driftSpeedKt() > 0.0
                && cell.driftHeadingDeg() != null) {
            double cellSpeedNmPerSec = cell.driftSpeedKt() / 3600.0;
            double cx = cellSpeedNmPerSec * Math.sin(MathUtils.toRadians(cell.driftHeadingDeg()));
            double cy = cellSpeedNmPerSec * Math.cos(MathUtils.toRadians(cell.driftHeadingDeg()));
            relVx = vx - cx;
            relVy = vy - cy;
        }
        double verticalRateFtPerSec = verticalSpeedFpm / 60.0;
        double altitudeFt = position.altitude.toDouble();

        double[] horizontal = horizontalInsideInterval(
                cellOffsetNm[0], cellOffsetNm[1], relVx, relVy, inclusiveRadiusNm);
        if (horizontal == null) {
            return null;
        }
        double[] altitude = altitudeInsideInterval(altitudeFt, verticalRateFtPerSec, baseFt, topFt);
        if (altitude == null) {
            return null;
        }

        double start = Math.max(horizontal[0], altitude[0]);
        double end = Math.min(horizontal[1], altitude[1]);
        if (start > end) {
            return null;
        }
        if (end < 0.0 || start > PREDICTION_HORIZON_SECONDS) {
            return null;
        }
        double clampedStart = Math.max(0.0, start);
        if (clampedStart > PREDICTION_HORIZON_SECONDS || clampedStart > end) {
            return null;
        }
        return clampedStart;
    }

    private static double[] planarOffsetNm(double fromLat, double fromLon, double toLat, double toLon) {
        double[] offsetKm = PositionUtils.planarOffsetKm(fromLat, fromLon, toLat, toLon);
        return new double[] {offsetKm[0] / NAUTICAL_MILES_TO_KM, offsetKm[1] / NAUTICAL_MILES_TO_KM};
    }

    private static double[] horizontalInsideInterval(
            double cellEastNm, double cellNorthNm, double vx, double vy, double radiusNm) {
        double speedSq = vx * vx + vy * vy;
        double centerDistSq = cellEastNm * cellEastNm + cellNorthNm * cellNorthNm;
        double radiusSq = radiusNm * radiusNm;

        if (speedSq <= STATIONARY_SPEED_NM_PER_SEC * STATIONARY_SPEED_NM_PER_SEC) {
            if (centerDistSq <= radiusSq) {
                return new double[] {0.0, PREDICTION_HORIZON_SECONDS};
            }
            return null;
        }

        double a = speedSq;
        double b = -2.0 * (vx * cellEastNm + vy * cellNorthNm);
        double c = centerDistSq - radiusSq;
        double discriminant = b * b - 4.0 * a * c;
        if (discriminant < 0.0) {
            return null;
        }
        double sqrtDisc = Math.sqrt(discriminant);
        double invTwoA = 1.0 / (2.0 * a);
        double tEnter = (-b - sqrtDisc) * invTwoA;
        double tExit = (-b + sqrtDisc) * invTwoA;
        if (tEnter > tExit) {
            double swap = tEnter;
            tEnter = tExit;
            tExit = swap;
        }
        double start = Math.max(0.0, tEnter);
        double end = Math.min(PREDICTION_HORIZON_SECONDS, tExit);
        if (start > end) {
            return null;
        }
        return new double[] {start, end};
    }

    private static double[] altitudeInsideInterval(
            double altitudeFt, double verticalRateFtPerSec, double baseFt, double topFt) {
        if (Math.abs(verticalRateFtPerSec) <= VERTICAL_RATE_EPSILON_FT_PER_SEC) {
            if (altitudeFt >= baseFt && altitudeFt <= topFt) {
                return new double[] {0.0, PREDICTION_HORIZON_SECONDS};
            }
            return null;
        }

        double tLow = (baseFt - altitudeFt) / verticalRateFtPerSec;
        double tHigh = (topFt - altitudeFt) / verticalRateFtPerSec;
        double tEnter = Math.min(tLow, tHigh);
        double tExit = Math.max(tLow, tHigh);
        double start = Math.max(0.0, tEnter);
        double end = Math.min(PREDICTION_HORIZON_SECONDS, tExit);
        if (start > end) {
            return null;
        }
        return new double[] {start, end};
    }

    private record WeatherAlertCandidate(
            WeatherAlert alert,
            int intensityRank,
            double entryTimeSeconds,
            int scenarioIndex) {

        static WeatherAlertCandidate inside(WeatherCellIntensity intensity, int scenarioIndex) {
            return new WeatherAlertCandidate(
                    new WeatherAlert(intensity, WeatherAlertTrigger.INSIDE),
                    intensityRank(intensity),
                    0.0,
                    scenarioIndex);
        }

        static WeatherAlertCandidate predicted(
                WeatherCellIntensity intensity, int scenarioIndex, double entryTimeSeconds) {
            return new WeatherAlertCandidate(
                    new WeatherAlert(intensity, WeatherAlertTrigger.PREDICTED),
                    intensityRank(intensity),
                    entryTimeSeconds,
                    scenarioIndex);
        }

        boolean outranks(WeatherAlertCandidate other) {
            int triggerRank = triggerRank(alert.trigger());
            int otherTriggerRank = triggerRank(other.alert.trigger());
            if (triggerRank != otherTriggerRank) {
                return triggerRank > otherTriggerRank;
            }
            if (intensityRank != other.intensityRank) {
                return intensityRank > other.intensityRank;
            }
            if (Double.compare(entryTimeSeconds, other.entryTimeSeconds) != 0) {
                return entryTimeSeconds < other.entryTimeSeconds;
            }
            return scenarioIndex < other.scenarioIndex;
        }

        private static int triggerRank(WeatherAlertTrigger trigger) {
            return trigger == WeatherAlertTrigger.INSIDE ? 1 : 0;
        }

        private static int intensityRank(WeatherCellIntensity intensity) {
            return switch (intensity) {
                case EXTREME -> 3;
                case HEAVY -> 2;
                case MODERATE -> 1;
                case LIGHT -> 0;
            };
        }
    }
}
