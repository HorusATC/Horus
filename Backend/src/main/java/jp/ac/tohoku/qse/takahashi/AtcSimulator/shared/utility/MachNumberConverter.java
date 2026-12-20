package jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility;

/**
 * Converts Mach number to true airspeed (TAS) under the ISA standard atmosphere.
 * Linear lapse to the tropopause (36,089 ft); constant 216.65 K above.
 */
public final class MachNumberConverter {

    private static final double SEA_LEVEL_TEMPERATURE_K = 288.15;
    private static final double LAPSE_RATE_K_PER_FT = 0.0019812;
    private static final double TROPOPAUSE_TEMPERATURE_K = 216.65;
    private static final double SPEED_OF_SOUND_FACTOR_KT = 38.967854;

    private MachNumberConverter() {
    }

    public static double machToTrueAirspeedKnots(double mach, double altitudeFt) {
        return mach * speedOfSoundKnots(altitudeFt);
    }

    static double temperatureKelvin(double altitudeFt) {
        double altitude = Math.max(0.0, altitudeFt);
        return Math.max(TROPOPAUSE_TEMPERATURE_K, SEA_LEVEL_TEMPERATURE_K - LAPSE_RATE_K_PER_FT * altitude);
    }

    static double speedOfSoundKnots(double altitudeFt) {
        return SPEED_OF_SOUND_FACTOR_KT * Math.sqrt(temperatureKelvin(altitudeFt));
    }
}
