package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;

class UniformWindFieldTest {

    @Test
    void measuredWindIsIdenticalAtDifferentPositionsAndAltitudes() {
        UniformWindField field = UniformWindField.of(UniformWind.measured(270, 20));
        HorizontalWind atOrigin = field.windAt(35.0, 139.0, 1000.0);
        HorizontalWind elsewhere = field.windAt(36.5, 140.2, 35000.0);
        assertEquals(atOrigin, elsewhere);
        assertEquals(270, atOrigin.directionDegOrZero());
        assertEquals(20, atOrigin.speedKnotsOrZero());
        assertEquals(field.reportedSurfaceWind(), UniformWind.measured(270, 20));
    }

    @Test
    void missingWindDoesNotAffectMotionAnywhere() {
        UniformWindField field = UniformWindField.of(UniformWind.missing());
        HorizontalWind low = field.windAt(35.0, 139.0, 0.0);
        HorizontalWind high = field.windAt(0.0, 0.0, 40000.0);
        assertEquals(HorizontalWind.none(), low);
        assertEquals(low, high);
        assertFalse(low.affectsMotion());
        assertEquals(UniformWind.missing(), field.reportedSurfaceWind());
    }

    @Test
    void calmWindDoesNotAffectMotionAnywhere() {
        UniformWindField field = UniformWindField.of(UniformWind.calm());
        HorizontalWind wind = field.windAt(35.0, 139.0, 5000.0);
        assertEquals(HorizontalWind.none(), wind);
        assertFalse(wind.affectsMotion());
        assertEquals(0, wind.speedKnotsOrZero());
        assertEquals(UniformWind.calm(), field.reportedSurfaceWind());
    }
}
