package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.DEFAULT_SIMULATION_ETA;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AirportCodeParsing;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AtisService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.departure.InitialClimbGeometry;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AirportCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.CreateAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.FlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.InitialPositionDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioAtisSeedDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioDepartDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SpawnWithFlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.DefaultAirports;

@Component
public class ScenarioAircraftSpawnSupport {

    private final ScenarioService scenarioService;
    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final AirportCatalog airportCatalog;
    private final AtisService atisService;
    private final ProcedureSpawnSupport procedureSpawnSupport;
    private final RunwayCatalog runwayCatalog;

    public ScenarioAircraftSpawnSupport(
            ScenarioService scenarioService,
            FlightPlanFromDtoConverter flightPlanConverter,
            AirportCatalog airportCatalog,
            AtisService atisService,
            ProcedureSpawnSupport procedureSpawnSupport,
            RunwayCatalog runwayCatalog) {
        this.scenarioService = scenarioService;
        this.flightPlanConverter = flightPlanConverter;
        this.airportCatalog = airportCatalog;
        this.atisService = atisService;
        this.procedureSpawnSupport = procedureSpawnSupport;
        this.runwayCatalog = runwayCatalog;
    }

    public ResponseEntity<Map<String, Object>> spawnAircraftNow(
            SpawnWithFlightPlanDto ac, ProcedureSpawnSupport.ResolveResult result) {
        CommercialAircraft aircraft = createAircraftFromSpawn(ac.flightPlan(), ac.initialPosition());
        if (result.kind() == ProcedureSpawnSupport.ResolveKind.OK) {
            procedureSpawnSupport.apply((AircraftBase) aircraft, result.mapped());
        } else {
            FlightPlan fp = flightPlanConverter.toDomain(ac.flightPlan());
            aircraft.setFlightPlan(fp);
        }
        ResponseEntity<Map<String, Object>> appliedDepart = applyDepartSeed((AircraftBase) aircraft, ac, result);
        if (appliedDepart != null) {
            return appliedDepart;
        }
        scenarioService.spawnAircraft(aircraft);
        return null;
    }

    public ResponseEntity<Map<String, Object>> validateAtisSeeds(List<ScenarioAtisSeedDto> seeds) {
        if (seeds == null || seeds.isEmpty()) {
            return null;
        }
        for (ScenarioAtisSeedDto seed : seeds) {
            String runway = seed.runwayInUse() == null
                    ? ""
                    : seed.runwayInUse().trim().toUpperCase(Locale.ROOT);
            var parsed = AirportIcao.parse(seed.icao());
            if (parsed.isEmpty()
                    || airportCatalog.find(parsed.get()).filter(a -> !a.runways().isEmpty()).isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", "Unknown airport: " + seed.icao()));
            }
            AirportIcao icao = parsed.get();
            if (runwayCatalog.findRunway(icao, runway).isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Unknown runway: " + runway + " at " + icao.value()));
            }
        }
        return null;
    }

    public void applyAtisSeeds(List<ScenarioAtisSeedDto> seeds) {
        if (seeds == null || seeds.isEmpty()) {
            return;
        }
        for (ScenarioAtisSeedDto seed : seeds) {
            AirportIcao.parse(seed.icao()).ifPresent(code ->
                    atisService.updateAtis(code, seed.runwayInUse(), null));
        }
    }

    public ResponseEntity<Map<String, Object>> validateDepartSeeds(List<SpawnWithFlightPlanDto> aircraft) {
        for (SpawnWithFlightPlanDto ac : aircraft) {
            ScenarioDepartDto depart = ac.depart();
            if (depart == null) {
                continue;
            }
            var runway = AirportIcao.parse(depart.airportIcao())
                    .flatMap(code -> runwayCatalog.findRunway(code, depart.runwayDesignator()));
            if (runway.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Runway not found: "
                                        + depart.airportIcao()
                                        + " "
                                        + depart.runwayDesignator()));
            }
            var endpoints = runwayCatalog.resolveDepartureEndpoints(runway.get());
            if (endpoints.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Runway not found: "
                                        + depart.airportIcao()
                                        + " "
                                        + depart.runwayDesignator()));
            }
            double startAltitudeFt = InitialClimbGeometry.startAltitudeFt(endpoints.get().startElevationFt());
            if (!InitialClimbGeometry.climbAltitudeValid(depart.climbAltitudeFt(), startAltitudeFt)) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Departure climb altitude must be at least 500 ft above the start altitude"));
            }
        }
        return null;
    }

    public ResponseEntity<Map<String, Object>> applyDepartSeed(
            AircraftBase aircraft,
            SpawnWithFlightPlanDto ac,
            ProcedureSpawnSupport.ResolveResult result) {
        ScenarioDepartDto depart = ac.depart();
        if (depart == null) {
            return null;
        }
        var runway = AirportIcao.parse(depart.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, depart.runwayDesignator()))
                .orElseThrow();
        var dep = runwayCatalog.resolveDepartureEndpoints(runway).orElseThrow();
        try {
            aircraft.beginInitialClimb(
                    dep.startLatitude(),
                    dep.startLongitude(),
                    dep.startElevationFt(),
                    dep.runwayHeadingDeg(),
                    dep.derElevationFt(),
                    depart.initialHeadingDeg(),
                    depart.climbAltitudeFt());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "message", ex.getMessage()));
        }
        if (result.kind() == ProcedureSpawnSupport.ResolveKind.OK
                && result.mapped() != null
                && result.mapped().vaConstraint() != null) {
            aircraft.armSidHandbackAfterInitialClimb(result.mapped().vaConstraint());
        }
        return null;
    }

    public CommercialAircraft createAircraftFromSpawn(FlightPlanDto fpDto, InitialPositionDto pos) {
        String depRaw = fpDto.departureAirport() != null
                ? fpDto.departureAirport()
                : DefaultAirports.DEPARTURE.value();
        String arrRaw = fpDto.arrivalAirport() != null
                ? fpDto.arrivalAirport()
                : DefaultAirports.ARRIVAL.value();
        var dep = AirportCodeParsing.requireIcaoOrEmpty(depRaw, "departureAirport");
        var arr = AirportCodeParsing.requireIcaoOrEmpty(arrRaw, "arrivalAirport");
        String originIata = dep.flatMap(airportCatalog::find)
                .flatMap(Airport::iata)
                .map(Object::toString)
                .orElse("");
        String destIata = arr.flatMap(airportCatalog::find)
                .flatMap(Airport::iata)
                .map(Object::toString)
                .orElse("");
        return AircraftFactory.createCommercialAircraft(
                new CreateAircraftDto(
                        fpDto.callsign(),
                        pos.latitude(),
                        pos.longitude(),
                        pos.altitude(),
                        pos.groundSpeed(),
                        pos.verticalSpeed(),
                        pos.heading(),
                        fpDto.aircraftType() != null ? fpDto.aircraftType() : "B738",
                        originIata,
                        dep.map(AirportIcao::value).orElse(""),
                        destIata,
                        arr.map(AirportIcao::value).orElse(""),
                        DEFAULT_SIMULATION_ETA.toString()));
    }

    public static SpawnWithFlightPlanDto withCallsign(SpawnWithFlightPlanDto ac, String callsign) {
        FlightPlanDto fp = ac.flightPlan();
        FlightPlanDto renamed = new FlightPlanDto(
                callsign,
                fp.aircraftType(),
                fp.departureAirport(),
                fp.arrivalAirport(),
                fp.cruiseAltitude(),
                fp.cruiseSpeed(),
                fp.route());
        return new SpawnWithFlightPlanDto(
                renamed, ac.initialPosition(), ac.spawnTime(), ac.procedureId(), ac.transitionId(), ac.depart());
    }
}
