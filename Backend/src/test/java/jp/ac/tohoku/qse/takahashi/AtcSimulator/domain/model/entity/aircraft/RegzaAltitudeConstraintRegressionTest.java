package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureFlightPlanMapper;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.ProcedureVerticalGuidance;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.VerticalConstraints;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AtsRouteFixPositionRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;

/**
 * REGZA regressions (PR #147 r3): evaluate at first fly-by on the flown path. SUPOKG is short
 * (~8155 floor vs AT 8000) and flagged; LUBLAG remains unreachable and flagged; rate ≤ 1640.
 */
class RegzaAltitudeConstraintRegressionTest {

    private static final double MAX_FPM = 1640.0;
    private static final double MAX_ACCEL = 3.0;

    @Test
    @DisplayName("SUPOKG@REGZA: flown-path envelope unreachable, flagged at first fly-by")
    void supokgRegzaFlaggedOnFlownPath() {
        var harness = new AltitudeConstraintSweepHarness();
        var catalog = new ProcedureCatalog();
        var mapper = new ProcedureFlightPlanMapper(new AtsRouteFixPositionRepository());
        var primary = catalog.findById("SUPOKG").orElseThrow();
        var mapped = mapper.map(new Callsign("SWP"), primary, Optional.empty(), null, null);
        var start = harness.startState(primary, mapped);
        var wps = mapped.flightPlan().getWaypoints();
        int regzaIdx = indexOf(wps, "REGZA");
        double pathNm = ProcedureVerticalGuidance.pathNmAlongActuallyFlown(
                start.position(),
                wps,
                regzaIdx,
                null,
                start.altitudeFt(),
                MAX_FPM,
                start.groundSpeedKt());
        double cruiseGs = mapped.flightPlan().getCruiseSpeed().toDouble();
        double floor = ProcedureVerticalGuidance.descentFloorFt(
                start.altitudeFt(), pathNm, start.groundSpeedKt(), cruiseGs, MAX_ACCEL, MAX_FPM);
        var constraint = VerticalConstraints.fromFlightPlanWaypoint(wps.get(regzaIdx));
        assertFalse(
                ProcedureVerticalGuidance.isReachableFromStart(
                        start.altitudeFt(),
                        pathNm,
                        start.groundSpeedKt(),
                        cruiseGs,
                        MAX_ACCEL,
                        MAX_FPM,
                        constraint),
                () -> String.format(
                        "SUPOKG@REGZA should be unreachable on flown path: floor=%.1f pathNm=%.2f",
                        floor,
                        pathNm));
        assertTrue(
                floor > 8000.0 + ProcedureVerticalGuidance.REACHABILITY_AT_BAND_FT,
                () -> String.format("expected floor > 8100, got %.1f", floor));
        assertTrue(
                floor >= 8100.0 && floor <= 8200.0,
                () -> String.format("expected floor ~8155, got %.1f", floor));

        var result = harness.fly(new AltitudeConstraintSweepHarness.CaseSpec("SUPOKG", null));
        assertTrue(
                result.seedUnreachableFixes().contains("REGZA"),
                "SUPOKG@REGZA must be seeded: " + result.seedUnreachableFixes());
        assertTrue(
                result.unreachableConstraintFixes().contains("REGZA"),
                "SUPOKG@REGZA must stay flagged: " + result.unreachableConstraintFixes());
        AltitudeConstraintSweepHarness.FixPass pass = result.passes().stream()
                .filter(p -> "REGZA".equals(p.fix()))
                .findFirst()
                .orElseThrow();
        assertTrue(
                pass.t() - pass.closestApproachT() <= 5,
                () -> String.format(
                        "SUPOKG@REGZA must pass at first fly-by; caT=%d passT=%d",
                        pass.closestApproachT(),
                        pass.t()));
        assertFalse(
                AltitudeConstraintSweepHarness.withinAcceptance(
                        AltitudeConstraint.AT,
                        AltitudeConstraintSweepHarness.strictDelta(
                                AltitudeConstraint.AT, pass.publishedFt(), pass.altFt())),
                () -> String.format(
                        "SUPOKG@REGZA must not record an in-band pass; alt=%.1f floor=%.1f",
                        pass.altFt(),
                        floor));
        assertTrue(
                pass.altFt() >= floor - 50.0,
                () -> String.format(
                        "SUPOKG@REGZA pass alt=%.1f below physical floor=%.1f", pass.altFt(), floor));
    }

    @Test
    @DisplayName("LUBLAG@REGZA: envelope unreachable, flagged, first pass not beyond physics")
    void lublagRegzaFlaggedWithoutImpossibleInBandPass() {
        var harness = new AltitudeConstraintSweepHarness();
        var catalog = new ProcedureCatalog();
        var mapper = new ProcedureFlightPlanMapper(new AtsRouteFixPositionRepository());
        var primary = catalog.findById("LUBLAG").orElseThrow();
        var mapped = mapper.map(new Callsign("SWP"), primary, Optional.empty(), null, null);
        var start = harness.startState(primary, mapped);
        var wps = mapped.flightPlan().getWaypoints();
        int regzaIdx = indexOf(wps, "REGZA");
        double pathNm = ProcedureVerticalGuidance.pathNmAlongActuallyFlown(
                start.position(),
                wps,
                regzaIdx,
                null,
                start.altitudeFt(),
                MAX_FPM,
                start.groundSpeedKt());
        double cruiseGs = mapped.flightPlan().getCruiseSpeed().toDouble();
        double floor = ProcedureVerticalGuidance.descentFloorFt(
                start.altitudeFt(), pathNm, start.groundSpeedKt(), cruiseGs, MAX_ACCEL, MAX_FPM);
        var constraint = VerticalConstraints.fromFlightPlanWaypoint(wps.get(regzaIdx));
        assertFalse(
                ProcedureVerticalGuidance.isReachableFromStart(
                        start.altitudeFt(),
                        pathNm,
                        start.groundSpeedKt(),
                        cruiseGs,
                        MAX_ACCEL,
                        MAX_FPM,
                        constraint),
                () -> String.format("LUBLAG@REGZA should be unreachable: floor=%.1f", floor));
        assertTrue(
                floor > 8000.0 + ProcedureVerticalGuidance.REACHABILITY_AT_BAND_FT,
                () -> String.format("expected floor > 8100, got %.1f", floor));

        var result = harness.fly(new AltitudeConstraintSweepHarness.CaseSpec("LUBLAG", null));
        assertTrue(
                result.seedUnreachableFixes().contains("REGZA"),
                "LUBLAG@REGZA must be seeded: " + result.seedUnreachableFixes());
        assertTrue(
                result.unreachableConstraintFixes().contains("REGZA"),
                "LUBLAG@REGZA must stay flagged: " + result.unreachableConstraintFixes());
        AltitudeConstraintSweepHarness.FixPass pass = result.passes().stream()
                .filter(p -> "REGZA".equals(p.fix()))
                .findFirst()
                .orElseThrow();
        assertTrue(
                pass.altFt() >= floor - 50.0,
                () -> String.format(
                        "LUBLAG@REGZA pass alt=%.1f is below physical floor=%.1f (impossible at 1640 fpm)",
                        pass.altFt(),
                        floor));
        assertFalse(
                AltitudeConstraintSweepHarness.withinAcceptance(
                        AltitudeConstraint.AT,
                        AltitudeConstraintSweepHarness.strictDelta(
                                AltitudeConstraint.AT, pass.publishedFt(), pass.altFt())),
                () -> String.format(
                        "LUBLAG@REGZA must not record an in-band pass; alt=%.1f floor=%.1f",
                        pass.altFt(),
                        floor));
    }

    @Test
    @DisplayName("SUPOKG/LUBLAG: no recorded segment exceeds 1640 fpm vertical rate")
    void regzaFlightsNeverExceedMaxVerticalRate() {
        var harness = new AltitudeConstraintSweepHarness();
        var catalog = new ProcedureCatalog();
        var mapper = new ProcedureFlightPlanMapper(new AtsRouteFixPositionRepository());
        for (String id : new String[] {"SUPOKG", "LUBLAG"}) {
            var primary = catalog.findById(id).orElseThrow();
            var mapped = mapper.map(new Callsign("SWP"), primary, Optional.empty(), null, null);
            CommercialAircraft aircraft = spawnLikeHarness(harness, primary, mapped);
            aircraft.assignProcedureRoute(mapped.flightPlan(), mapped.vaConstraint());
            double prevAlt = aircraft.getAircraftPosition().altitude.toDouble();
            for (int t = 1; t <= 500; t++) {
                aircraft.calculateNextAircraftVector(1.0);
                aircraft.calculateNextAircraftPosition(1.0);
                double alt = aircraft.getAircraftPosition().altitude.toDouble();
                double vs = aircraft.getAircraftVector().verticalSpeed.toDouble();
                double tickRate = Math.abs(alt - prevAlt) * 60.0;
                if (Math.abs(vs) > MAX_FPM + 1.0) {
                    fail(id + " verticalSpeed exceeds 1640 at t=" + t + " vs=" + vs);
                }
                if (tickRate > MAX_FPM + 1.0) {
                    fail(id + " altitude delta exceeds 1640 fpm at t=" + t + " rate=" + tickRate);
                }
                prevAlt = alt;
                if (aircraft.getCurrentWaypointIndex()
                        > indexOf(mapped.flightPlan().getWaypoints(), "REGZA")) {
                    break;
                }
            }
        }
    }

    private static CommercialAircraft spawnLikeHarness(
            AltitudeConstraintSweepHarness harness,
            jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.InstrumentProcedure
                    primary,
            ProcedureFlightPlanMapper.MappedProcedureRoute mapped) {
        var start = harness.startState(primary, mapped);
        double hdg = bearing(start, mapped.flightPlan().getWaypoints().size() > 1
                ? mapped.flightPlan().getWaypoints().get(1)
                : mapped.flightPlan().getWaypoints().get(0));
        return new CommercialAircraft(
                new Callsign("SWP"),
                new AircraftType("B738"),
                new AircraftPosition(
                        start.position().latitude,
                        start.position().longitude,
                        new Altitude(start.altitudeFt())),
                new AircraftVector(
                        new Heading(hdg),
                        new GroundSpeed(start.groundSpeedKt()),
                        new VerticalSpeed(0)), Optional.of(AirportIata.of("NRT")), Optional.of(AirportIcao.of("RJAA")), Optional.of(AirportIata.of("LAX")), Optional.of(AirportIcao.of("KLAX")),
                "2026-11-23T00:00:00Z");
    }

    private static double bearing(
            AltitudeConstraintSweepHarness.StartState start, FlightPlanWaypoint next) {
        return jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils
                .calculateBearingToTarget(
                        new AircraftPosition(
                                start.position().latitude,
                                start.position().longitude,
                                new Altitude(0)),
                        next.getPosition().latitude.toDouble(),
                        next.getPosition().longitude.toDouble());
    }

    private static int indexOf(java.util.List<FlightPlanWaypoint> wps, String name) {
        for (int i = 0; i < wps.size(); i++) {
            if (name.equals(wps.get(i).getFixName())) {
                return i;
            }
        }
        throw new IllegalStateException("missing fix " + name);
    }
}
