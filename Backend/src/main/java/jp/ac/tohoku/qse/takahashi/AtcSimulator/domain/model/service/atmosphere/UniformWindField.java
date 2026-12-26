package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import java.util.Objects;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;

public final class UniformWindField implements WindField {

    private final UniformWind wind;

    private UniformWindField(UniformWind wind) {
        this.wind = wind;
    }

    public static UniformWindField of(UniformWind wind) {
        return new UniformWindField(wind != null ? wind : UniformWind.missing());
    }

    public UniformWind reportedSurfaceWind() {
        return wind;
    }

    @Override
    public HorizontalWind windAt(double latitudeDeg, double longitudeDeg, double altitudeFt) {
        return HorizontalWind.from(wind);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof UniformWindField that)) {
            return false;
        }
        return wind.equals(that.wind);
    }

    @Override
    public int hashCode() {
        return Objects.hash(wind);
    }

    @Override
    public String toString() {
        return "UniformWindField[" + wind + "]";
    }
}
