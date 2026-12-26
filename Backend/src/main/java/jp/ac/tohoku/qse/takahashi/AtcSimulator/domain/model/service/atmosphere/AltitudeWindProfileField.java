package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WindProfileLevel;

public final class AltitudeWindProfileField implements WindField {

    private final List<WindProfileLevel> levels;

    private AltitudeWindProfileField(List<WindProfileLevel> levels) {
        this.levels = List.copyOf(levels);
    }

    public static AltitudeWindProfileField of(List<WindProfileLevel> levels) {
        if (levels == null || levels.isEmpty()) {
            throw new IllegalArgumentException("wind profile levels must not be empty");
        }
        List<WindProfileLevel> copy = new ArrayList<>(levels.size());
        Integer previousAltitude = null;
        for (WindProfileLevel level : levels) {
            if (level == null) {
                throw new IllegalArgumentException("wind profile level must not be null");
            }
            if (previousAltitude != null && level.altitudeFt() <= previousAltitude) {
                throw new IllegalArgumentException(
                        "wind profile altitudes must be strictly ascending");
            }
            previousAltitude = level.altitudeFt();
            copy.add(level);
        }
        return new AltitudeWindProfileField(copy);
    }

    public List<WindProfileLevel> levels() {
        return levels;
    }

    @Override
    public HorizontalWind windAt(double latitudeDeg, double longitudeDeg, double altitudeFt) {
        if (levels.size() == 1) {
            return levels.get(0).asHorizontalWind();
        }
        WindProfileLevel lowest = levels.get(0);
        WindProfileLevel highest = levels.get(levels.size() - 1);
        if (altitudeFt <= lowest.altitudeFt()) {
            return lowest.asHorizontalWind();
        }
        if (altitudeFt >= highest.altitudeFt()) {
            return highest.asHorizontalWind();
        }
        for (int i = 0; i < levels.size() - 1; i++) {
            WindProfileLevel lower = levels.get(i);
            WindProfileLevel upper = levels.get(i + 1);
            if (altitudeFt <= upper.altitudeFt()) {
                return interpolate(lower, upper, altitudeFt);
            }
        }
        return highest.asHorizontalWind();
    }

    private static HorizontalWind interpolate(
            WindProfileLevel lower, WindProfileLevel upper, double altitudeFt) {
        double span = upper.altitudeFt() - lower.altitudeFt();
        double t = span == 0.0 ? 0.0 : (altitudeFt - lower.altitudeFt()) / span;
        int speedKt = (int) Math.round(lower.speedKt() + t * (upper.speedKt() - lower.speedKt()));
        if (speedKt <= 0) {
            return HorizontalWind.none();
        }
        int directionDeg = interpolateDirectionDeg(lower, upper, t);
        return HorizontalWind.measured(directionDeg, speedKt);
    }

    private static int interpolateDirectionDeg(
            WindProfileLevel lower, WindProfileLevel upper, double t) {
        int fromDeg = lower.directionDeg();
        int toDeg = upper.directionDeg();
        int delta = shortestArcDeltaClockwiseOnTie(fromDeg, toDeg);
        int rounded = (int) Math.round(fromDeg + t * delta);
        int normalized = Math.floorMod(rounded, 360);
        if (normalized == 0) {
            return UniformWind.MAX_DIRECTION_DEG;
        }
        return normalized;
    }

    static int shortestArcDeltaClockwiseOnTie(int fromDeg, int toDeg) {
        int delta = Math.floorMod(toDeg - fromDeg, 360);
        if (delta > 180) {
            return delta - 360;
        }
        return delta;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof AltitudeWindProfileField that)) {
            return false;
        }
        return levels.equals(that.levels);
    }

    @Override
    public int hashCode() {
        return Objects.hash(levels);
    }

    @Override
    public String toString() {
        return "AltitudeWindProfileField" + levels;
    }
}
