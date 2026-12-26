package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere;

import java.util.Objects;

public final class HorizontalWind {

    private final int directionDegFrom;
    private final int speedKt;

    private HorizontalWind(int directionDegFrom, int speedKt) {
        this.directionDegFrom = directionDegFrom;
        this.speedKt = speedKt;
    }

    public static HorizontalWind none() {
        return new HorizontalWind(0, 0);
    }

    public static HorizontalWind measured(int directionDegFrom, int speedKt) {
        if (speedKt < 0) {
            throw new IllegalArgumentException("wind speedKt must be >= 0, got " + speedKt);
        }
        if (speedKt == 0) {
            return none();
        }
        if (directionDegFrom < UniformWind.MIN_DIRECTION_DEG
                || directionDegFrom > UniformWind.MAX_DIRECTION_DEG) {
            throw new IllegalArgumentException(
                    "wind directionDeg must be "
                            + UniformWind.MIN_DIRECTION_DEG
                            + ".."
                            + UniformWind.MAX_DIRECTION_DEG
                            + " (true), got "
                            + directionDegFrom);
        }
        return new HorizontalWind(directionDegFrom, speedKt);
    }

    public static HorizontalWind from(UniformWind wind) {
        if (wind == null || !wind.affectsMotion()) {
            return none();
        }
        return measured(wind.directionDegOrZero(), wind.speedKnotsOrZero());
    }

    public boolean affectsMotion() {
        return speedKt > 0;
    }

    public int directionDegOrZero() {
        return affectsMotion() ? directionDegFrom : 0;
    }

    public int speedKnotsOrZero() {
        return speedKt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof HorizontalWind that)) {
            return false;
        }
        return directionDegFrom == that.directionDegFrom && speedKt == that.speedKt;
    }

    @Override
    public int hashCode() {
        return Objects.hash(directionDegFrom, speedKt);
    }

    @Override
    public String toString() {
        if (!affectsMotion()) {
            return "HorizontalWind[none]";
        }
        return "HorizontalWind[from=" + directionDegFrom + ", " + speedKt + "kt]";
    }
}
