package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WindProfileLevel;

class AltitudeWindProfileFieldTest {

    @Test
    void clampsBelowLowestAndAboveHighest() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(1000, 90, 10),
                WindProfileLevel.of(10000, 270, 40)));
        assertEquals(HorizontalWind.measured(90, 10), field.windAt(35.0, 139.0, 0.0));
        assertEquals(HorizontalWind.measured(90, 10), field.windAt(35.0, 139.0, 500.0));
        assertEquals(HorizontalWind.measured(270, 40), field.windAt(35.0, 139.0, 10000.0));
        assertEquals(HorizontalWind.measured(270, 40), field.windAt(35.0, 139.0, 50000.0));
    }

    @Test
    void interpolatesSpeedLinearlyAndDirectionOnShortestArc() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 350, 10),
                WindProfileLevel.of(10000, 10, 30)));
        HorizontalWind mid = field.windAt(35.0, 139.0, 5000.0);
        assertEquals(20, mid.speedKnotsOrZero());
        assertEquals(360, mid.directionDegOrZero());
    }

    @Test
    void wrapsAcross360And0() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 350, 20),
                WindProfileLevel.of(1000, 10, 20)));
        HorizontalWind mid = field.windAt(0.0, 0.0, 500.0);
        assertEquals(20, mid.speedKnotsOrZero());
        assertEquals(360, mid.directionDegOrZero());
    }

    @Test
    void wrapsFrom10To350AcrossZero() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 10, 20),
                WindProfileLevel.of(1000, 350, 20)));
        HorizontalWind mid = field.windAt(0.0, 0.0, 500.0);
        assertEquals(20, mid.speedKnotsOrZero());
        assertEquals(360, mid.directionDegOrZero());
        assertEquals(-20, AltitudeWindProfileField.shortestArcDeltaClockwiseOnTie(10, 350));
    }

    @Test
    void interpolatesAcrossThreeLevelsIncludingInteriorAltitude() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 90, 10),
                WindProfileLevel.of(10000, 180, 20),
                WindProfileLevel.of(30000, 270, 40)));
        HorizontalWind interior = field.windAt(35.0, 139.0, 10000.0);
        assertEquals(20, interior.speedKnotsOrZero());
        assertEquals(180, interior.directionDegOrZero());
        HorizontalWind firstSpan = field.windAt(35.0, 139.0, 5000.0);
        assertEquals(15, firstSpan.speedKnotsOrZero());
        assertEquals(135, firstSpan.directionDegOrZero());
        HorizontalWind secondSpan = field.windAt(35.0, 139.0, 20000.0);
        assertEquals(30, secondSpan.speedKnotsOrZero());
        assertEquals(225, secondSpan.directionDegOrZero());
    }

    @Test
    void roundsFractionalDirectionAndSpeedToIntegers() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 10, 10),
                WindProfileLevel.of(3, 20, 20)));
        HorizontalWind firstThird = field.windAt(0.0, 0.0, 1.0);
        assertEquals(13, firstThird.speedKnotsOrZero());
        assertEquals(13, firstThird.directionDegOrZero());
        HorizontalWind secondThird = field.windAt(0.0, 0.0, 2.0);
        assertEquals(17, secondThird.speedKnotsOrZero());
        assertEquals(17, secondThird.directionDegOrZero());
    }

    @Test
    void exactly180DegreesUsesClockwiseArc() {
        assertEquals(180, AltitudeWindProfileField.shortestArcDeltaClockwiseOnTie(90, 270));
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 90, 20),
                WindProfileLevel.of(1000, 270, 20)));
        HorizontalWind mid = field.windAt(0.0, 0.0, 500.0);
        assertEquals(20, mid.speedKnotsOrZero());
        assertEquals(180, mid.directionDegOrZero());
    }

    @Test
    void calmLevelReturnsNoneAtThatAltitude() {
        AltitudeWindProfileField field = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 180, 0),
                WindProfileLevel.of(10000, 270, 40)));
        HorizontalWind atSurface = field.windAt(35.0, 139.0, 0.0);
        assertEquals(HorizontalWind.none(), atSurface);
        assertFalse(atSurface.affectsMotion());
        HorizontalWind high = field.windAt(35.0, 139.0, 10000.0);
        assertEquals(HorizontalWind.measured(270, 40), high);
        HorizontalWind mid = field.windAt(35.0, 139.0, 5000.0);
        assertEquals(20, mid.speedKnotsOrZero());
        assertEquals(225, mid.directionDegOrZero());
    }

    @Test
    void singleLevelIsConstantEverywhere() {
        AltitudeWindProfileField field =
                AltitudeWindProfileField.of(List.of(WindProfileLevel.of(5000, 160, 12)));
        assertEquals(HorizontalWind.measured(160, 12), field.windAt(0.0, 0.0, 0.0));
        assertEquals(HorizontalWind.measured(160, 12), field.windAt(40.0, 140.0, 60000.0));
        assertEquals(HorizontalWind.measured(160, 12), field.windAt(35.0, 139.0, 5000.0));
    }

    @Test
    void equalityAndHashCodeFollowLevels() {
        List<WindProfileLevel> levels = List.of(
                WindProfileLevel.of(0, 90, 10), WindProfileLevel.of(10000, 270, 30));
        AltitudeWindProfileField a = AltitudeWindProfileField.of(levels);
        AltitudeWindProfileField b = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 90, 10), WindProfileLevel.of(10000, 270, 30)));
        AltitudeWindProfileField c = AltitudeWindProfileField.of(List.of(
                WindProfileLevel.of(0, 90, 10), WindProfileLevel.of(10000, 270, 31)));
        assertEquals(a, b);
        assertEquals(a.hashCode(), b.hashCode());
        assertNotEquals(a, c);
        assertTrue(a.equals(a));
        assertFalse(a.equals(null));
        assertFalse(a.equals(UniformWindField.of(
                jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind
                        .measured(90, 10))));
    }
}
