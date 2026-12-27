package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import java.util.List;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Route;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.RoutePoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Waypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

public final class TestFixtures {

    private TestFixtures() {}

    public static Waypoint wp(String name, double lat, double lon) {
        return new Waypoint(name, lat, lon, "waypoint");
    }

    public static RoutePoint rp(String name, double lat, double lon) {
        return new RoutePoint(name, lat, lon, "waypoint");
    }

    public static Route route(String name, RoutePoint... points) {
        return new Route(name, "test", List.of(points));
    }

    public static Airport airport(String icao, double lat, double lon) {
        return new Airport(
                AirportIcao.of(icao), Optional.empty(), icao, new GeoPoint(lat, lon), List.of());
    }

    public static RiskAssessment riskAssessment(double riskLevel) {
        return new RiskAssessment(
                riskLevel,
                120.0,
                3.0,
                800.0,
                false,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
    }

    public static RiskAssessment riskAssessment(
            double riskLevel,
            double timeToClosest,
            double closestHorizontalDistance,
            double closestVerticalDistance,
            boolean isConflictPredicted) {
        return new RiskAssessment(
                riskLevel,
                timeToClosest,
                closestHorizontalDistance,
                closestVerticalDistance,
                isConflictPredicted);
    }
}
