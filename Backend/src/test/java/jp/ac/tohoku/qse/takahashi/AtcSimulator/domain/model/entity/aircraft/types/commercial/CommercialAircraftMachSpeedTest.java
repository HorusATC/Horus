package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.NavigationMode;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindTriangle;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.MachNumberConverter;

class CommercialAircraftMachSpeedTest {

    private static final double DT = SimulationTiming.SIM_DELTA_SECONDS;

    @Test
    void machAcceleratesTowardIsaTas() {
        CommercialAircraft aircraft = aircraftAt(10_000, 250);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                null,
                0.78);

        double before = aircraft.getAircraftVector().trueAirspeedKnots;
        double expected = MachNumberConverter.machToTrueAirspeedKnots(0.78, 10_000);
        assertTrue(expected > before + 5);

        aircraft.calculateNextAircraftVector(DT);
        assertTrue(aircraft.getAircraftVector().trueAirspeedKnots > before);
        assertEquals(0.78, aircraft.getInstructedMach(), 1e-9);
        assertNull(aircraft.getInstructedIndicatedAirspeedKnots());
    }

    @Test
    void machDeceleratesTowardIsaTas() {
        CommercialAircraft aircraft = aircraftAt(30_000, 480);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        double expected = MachNumberConverter.machToTrueAirspeedKnots(0.70, 30_000);
        assertTrue(480 > expected + 5);

        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(30_000), new GroundSpeed(480)),
                null,
                0.70);
        double before = aircraft.getAircraftVector().trueAirspeedKnots;
        aircraft.calculateNextAircraftVector(DT);
        assertTrue(aircraft.getAircraftVector().trueAirspeedKnots < before);
    }

    @Test
    void altitudeChangeUpdatesTargetTasOnSubsequentTicks() {
        CommercialAircraft aircraft = aircraftAt(20_000, 400);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(30_000), new GroundSpeed(400)),
                null,
                0.78);

        double targetAt20k = MachNumberConverter.machToTrueAirspeedKnots(0.78, 20_000);
        double targetAt30k = MachNumberConverter.machToTrueAirspeedKnots(0.78, 30_000);
        assertTrue(targetAt30k < targetAt20k - 5);

        for (int i = 0; i < 40; i++) {
            aircraft.calculateNextAircraftVector(DT);
        }
        assertEquals(targetAt20k, aircraft.getAircraftVector().trueAirspeedKnots, 5.0);

        aircraft.setAircraftPosition(new AircraftPosition(
                aircraft.getAircraftPosition().latitude,
                aircraft.getAircraftPosition().longitude,
                new Altitude(30_000)));

        double before = aircraft.getAircraftVector().trueAirspeedKnots;
        aircraft.calculateNextAircraftVector(DT);
        assertTrue(aircraft.getAircraftVector().trueAirspeedKnots < before);
    }

    @Test
    void laterGroundSpeedInstructionClearsMach() {
        CommercialAircraft aircraft = aircraftAt(10_000, 250);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                null,
                0.78);
        assertEquals(0.78, aircraft.getInstructedMach(), 1e-9);

        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(280)));
        assertNull(aircraft.getInstructedMach());
        assertNull(aircraft.getInstructedIndicatedAirspeedKnots());
    }

    @Test
    void laterIasInstructionClearsMach() {
        CommercialAircraft aircraft = aircraftAt(10_000, 250);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                null,
                0.78);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                250);
        assertNull(aircraft.getInstructedMach());
        assertEquals(250, aircraft.getInstructedIndicatedAirspeedKnots());
    }

    @Test
    void machIsIgnoredInFlightPlanDirectToAndHolding() {
        for (NavigationMode mode : new NavigationMode[] {
            NavigationMode.FLIGHT_PLAN, NavigationMode.DIRECT_TO, NavigationMode.HOLDING
        }) {
            CommercialAircraft aircraft = aircraftAt(10_000, 250);
            aircraft.setNavigationMode(NavigationMode.HEADING);
            aircraft.setInstructedVector(
                    new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                    null,
                    0.90);
            aircraft.setNavigationMode(mode);
            assertEquals(0.90, aircraft.getInstructedMach(), 1e-9);

            double before = aircraft.getAircraftVector().trueAirspeedKnots;
            aircraft.calculateNextAircraftVector(DT);
            assertEquals(
                    before,
                    aircraft.getAircraftVector().trueAirspeedKnots,
                    1.0,
                    mode + " must keep GS target and ignore stored Mach");
        }
    }

    @Test
    void machIsAppliedInPlainHeading() {
        CommercialAircraft aircraft = aircraftAt(10_000, 250);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                null,
                0.78);
        double before = aircraft.getAircraftVector().trueAirspeedKnots;
        aircraft.calculateNextAircraftVector(DT);
        assertTrue(aircraft.getAircraftVector().trueAirspeedKnots > before);
    }

    @Test
    void machIsAppliedInInitialClimb() {
        CommercialAircraft climb = aircraftAt(5_000, 180);
        climb.setInstructedVector(
                new InstructedVector(new Heading(150), new Altitude(5_000), new GroundSpeed(180)),
                null,
                0.50);
        climb.beginInitialClimb(35.56, 139.77, 20.5, 149.88, 18.2, null, 3000);
        assertTrue(climb.isInitialClimbActive());
        assertEquals(0.50, climb.getInstructedMach(), 1e-9);

        double before = climb.getAircraftVector().trueAirspeedKnots;
        double target = MachNumberConverter.machToTrueAirspeedKnots(
                0.50, climb.getAircraftPosition().altitude.toDouble());
        climb.calculateNextAircraftVector(DT);
        double after = climb.getAircraftVector().trueAirspeedKnots;
        assertTrue(
                Math.abs(after - target) < Math.abs(before - target)
                        || Math.abs(after - target) < 1.0,
                "InitialClimb should move TAS toward Mach target");
    }

    @Test
    void machIsAppliedInFinalApproach() throws Exception {
        CommercialAircraft onFinal = aircraftAt(3_000, 160);
        onFinal.setNavigationMode(NavigationMode.HEADING);
        onFinal.setInstructedVector(
                new InstructedVector(new Heading(150), new Altitude(3_000), new GroundSpeed(160)),
                null,
                0.45);
        onFinal.joinFinalApproachIntercept(
                new FixPosition(new Latitude(35.1), new Longitude(139.1)),
                "FA",
                149.88);
        invokeOnDirectToTargetReached(onFinal);
        assertEquals(NavigationMode.HEADING, onFinal.getNavigationMode());
        assertEquals(0.45, onFinal.getInstructedMach(), 1e-9);

        double before = onFinal.getAircraftVector().trueAirspeedKnots;
        double target = MachNumberConverter.machToTrueAirspeedKnots(0.45, 3_000);
        assertTrue(target > before + 5);
        onFinal.calculateNextAircraftVector(DT);
        assertTrue(onFinal.getAircraftVector().trueAirspeedKnots > before);
    }

    @Test
    void windTriangleAppliesToMachTargetTas() {
        CommercialAircraft aircraft = aircraftAt(10_000, 250);
        // Headwind on eastbound track so |GS − TAS| is large (pure crosswind is only ~1 kt).
        UniformWind wind = UniformWind.measured(90, 40);
        aircraft.setAmbientWind(wind);
        aircraft.setNavigationMode(NavigationMode.HEADING);
        aircraft.setInstructedVector(
                new InstructedVector(new Heading(90), new Altitude(10_000), new GroundSpeed(250)),
                null,
                0.78);

        for (int i = 0; i < 200; i++) {
            aircraft.calculateNextAircraftVector(DT);
        }

        double tas = aircraft.getAircraftVector().trueAirspeedKnots;
        double expectedTas = MachNumberConverter.machToTrueAirspeedKnots(0.78, 10_000);
        assertEquals(expectedTas, tas, 5.0);

        WindTriangle.GroundVelocity gv =
                WindTriangle.groundVelocity(aircraft.getAircraftVector().heading.toDouble(), tas, wind);
        assertEquals(gv.groundSpeedKt(), aircraft.getAircraftVector().groundSpeed.toDouble(), 1.0);
        assertTrue(Math.abs(tas - aircraft.getAircraftVector().groundSpeed.toDouble()) > 5.0);
    }

    private static void invokeOnDirectToTargetReached(AircraftBase aircraft) throws Exception {
        Method method = AircraftBase.class.getDeclaredMethod("onDirectToTargetReached");
        method.setAccessible(true);
        method.invoke(aircraft);
    }

    private static CommercialAircraft aircraftAt(double altitudeFt, double groundSpeedKt) {
        return new CommercialAircraft(
                new Callsign("MACH01"),
                new AircraftType("B738"),
                new AircraftPosition(
                        new Latitude(35.0), new Longitude(139.0), new Altitude(altitudeFt)),
                new AircraftVector(
                        new Heading(90),
                        new GroundSpeed(groundSpeedKt),
                        new VerticalSpeed(0)),
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                "2026-01-01T00:00:00Z");
    }
}
