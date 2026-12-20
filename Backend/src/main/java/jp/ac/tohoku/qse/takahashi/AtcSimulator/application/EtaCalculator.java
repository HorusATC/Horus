package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.MIN_ETA_GROUND_SPEED_KNOTS;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.NavigationMode;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

/**
 * Pure helper: remaining flight-plan distance / ground speed → ISO-8601 UTC ETA.
 */
public final class EtaCalculator {

    private EtaCalculator() {
    }

    /**
     * @return dynamic ETA when a route and usable ground speed exist; empty for caller fallback
     */
    public static Optional<String> calculate(CommercialAircraft aircraft, Instant currentSimInstant) {
        Objects.requireNonNull(aircraft, "aircraft");
        Objects.requireNonNull(currentSimInstant, "currentSimInstant");

        FlightPlan plan = aircraft.getFlightPlan();
        if (plan == null) {
            return Optional.empty();
        }
        List<FlightPlanWaypoint> waypoints = plan.getWaypoints();
        int index = aircraft.getCurrentWaypointIndex();
        if (index < 0 || index >= waypoints.size()) {
            return Optional.empty();
        }
        if (aircraft.getNavigationMode() == NavigationMode.HOLDING) {
            return Optional.empty();
        }

        double groundSpeedKnots = aircraft.getAircraftVector().groundSpeed.toDouble();
        if (!Double.isFinite(groundSpeedKnots) || groundSpeedKnots < MIN_ETA_GROUND_SPEED_KNOTS) {
            return Optional.empty();
        }

        double remainingDistanceNm = GeodeticUtils.distanceToFix(
                aircraft.getAircraftPosition(), waypoints.get(index).getPosition());
        for (int i = index; i < waypoints.size() - 1; i++) {
            remainingDistanceNm += horizontalDistanceNm(
                    waypoints.get(i).getPosition(), waypoints.get(i + 1).getPosition());
        }
        if (!Double.isFinite(remainingDistanceNm) || remainingDistanceNm < 0.0) {
            return Optional.empty();
        }

        long remainingSeconds = Math.round((remainingDistanceNm / groundSpeedKnots) * 3600.0);
        return Optional.of(
                currentSimInstant.plusSeconds(remainingSeconds).truncatedTo(ChronoUnit.SECONDS).toString());
    }

    private static double horizontalDistanceNm(FixPosition from, FixPosition to) {
        AircraftPosition a = new AircraftPosition(from.latitude, from.longitude, new Altitude(0.0));
        AircraftPosition b = new AircraftPosition(to.latitude, to.longitude, new Altitude(0.0));
        return GeodeticUtils.calculateHorizontalDistance(a, b);
    }
}
