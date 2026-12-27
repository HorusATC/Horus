package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere;

import java.util.Objects;

public final class WindProfileLevel {

    public static final int MIN_ALTITUDE_FT = 0;
    public static final int MAX_ALTITUDE_FT = 60_000;

    private final int altitudeFt;
    private final int directionDeg;
    private final int speedKt;

    private WindProfileLevel(int altitudeFt, int directionDeg, int speedKt) {
        this.altitudeFt = altitudeFt;
        this.directionDeg = directionDeg;
        this.speedKt = speedKt;
    }

    public static WindProfileLevel of(int altitudeFt, int directionDeg, int speedKt) {
        if (altitudeFt < MIN_ALTITUDE_FT || altitudeFt > MAX_ALTITUDE_FT) {
            throw new IllegalArgumentException(
                    "wind profile altitudeFt must be "
                            + MIN_ALTITUDE_FT
                            + ".."
                            + MAX_ALTITUDE_FT
                            + ", got "
                            + altitudeFt);
        }
        if (speedKt < 0 || speedKt > UniformWind.MAX_SPEED_KT) {
            throw new IllegalArgumentException(
                    "wind profile speedKt must be 0.." + UniformWind.MAX_SPEED_KT + ", got " + speedKt);
        }
        if (directionDeg < UniformWind.MIN_DIRECTION_DEG
                || directionDeg > UniformWind.MAX_DIRECTION_DEG) {
            throw new IllegalArgumentException(
                    "wind profile directionDeg must be "
                            + UniformWind.MIN_DIRECTION_DEG
                            + ".."
                            + UniformWind.MAX_DIRECTION_DEG
                            + " (true), got "
                            + directionDeg);
        }
        return new WindProfileLevel(altitudeFt, directionDeg, speedKt);
    }

    public int altitudeFt() {
        return altitudeFt;
    }

    public int directionDeg() {
        return directionDeg;
    }

    public int speedKt() {
        return speedKt;
    }

    public HorizontalWind asHorizontalWind() {
        if (speedKt == 0) {
            return HorizontalWind.none();
        }
        return HorizontalWind.measured(directionDeg, speedKt);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof WindProfileLevel that)) {
            return false;
        }
        return altitudeFt == that.altitudeFt
                && directionDeg == that.directionDeg
                && speedKt == that.speedKt;
    }

    @Override
    public int hashCode() {
        return Objects.hash(altitudeFt, directionDeg, speedKt);
    }

    @Override
    public String toString() {
        if (speedKt == 0) {
            return "WindProfileLevel[" + altitudeFt + "ft, calm]";
        }
        return "WindProfileLevel[" + altitudeFt + "ft, from=" + directionDeg + ", " + speedKt + "kt]";
    }
}
