package jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class MachNumberConverterTest {

    private static final double TOLERANCE_KT = 0.5;

    @Test
    void seaLevelSpeedOfSoundIsAbout661Point5Knots() {
        assertEquals(661.5, MachNumberConverter.machToTrueAirspeedKnots(1.0, 0), TOLERANCE_KT);
    }

    @Test
    void fl200MatchesIsaLapse() {
        assertEquals(614.3, MachNumberConverter.machToTrueAirspeedKnots(1.0, 20_000), TOLERANCE_KT);
    }

    @Test
    void fl300MatchesIsaLapse() {
        assertEquals(589.3, MachNumberConverter.machToTrueAirspeedKnots(1.0, 30_000), TOLERANCE_KT);
    }

    @Test
    void tropopauseMatchesIsa() {
        assertEquals(573.6, MachNumberConverter.machToTrueAirspeedKnots(1.0, 36_089), TOLERANCE_KT);
    }

    @Test
    void fl400UsesConstantTropopauseTemperature() {
        assertEquals(573.6, MachNumberConverter.machToTrueAirspeedKnots(1.0, 40_000), TOLERANCE_KT);
        assertEquals(
                MachNumberConverter.machToTrueAirspeedKnots(1.0, 36_089),
                MachNumberConverter.machToTrueAirspeedKnots(1.0, 40_000),
                0.05);
    }

    @Test
    void negativeAltitudeIsClampedToSeaLevel() {
        assertEquals(
                MachNumberConverter.machToTrueAirspeedKnots(0.78, 0),
                MachNumberConverter.machToTrueAirspeedKnots(0.78, -500),
                1e-9);
    }
}
