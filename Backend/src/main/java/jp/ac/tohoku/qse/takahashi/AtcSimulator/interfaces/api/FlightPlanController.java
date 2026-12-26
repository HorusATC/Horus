package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.DEFAULT_SIMULATION_ETA;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AirportCodeParsing;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureFlightPlanMapper;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftConflictException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftNotFoundException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.InvalidParameterException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraintUpdateResult;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldingPatternGeometry;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.InstrumentProcedure;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.PublishedHold;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AirportCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AltitudeConstraintRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AltitudeConstraintResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AssignProcedureRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AssignProcedureResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.CreateAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.DepartRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.DirectToRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.FinalApproachRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.FlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.FlightPlanStatusDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.GoAroundRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.HoldRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.InitialPositionDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SpawnWithFlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.TowerHandoffRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.DefaultAirports;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/aircraft")
public class FlightPlanController {

    private static final Logger logger = LoggerFactory.getLogger(FlightPlanController.class);

    private final ScenarioService scenarioService;
    private final AircraftRepository aircraftRepository;
    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final AirportCatalog airportCatalog;
    private final RunwayCatalog runwayCatalog;
    private final ProcedureCatalog procedureCatalog;
    private final ProcedureFlightPlanMapper procedureFlightPlanMapper;
    private final ProcedureSpawnSupport procedureSpawnSupport;

    public FlightPlanController(ScenarioService scenarioService, AircraftRepository aircraftRepository,
            FlightPlanFromDtoConverter flightPlanConverter, AirportCatalog airportCatalog,
            RunwayCatalog runwayCatalog, ProcedureCatalog procedureCatalog,
            ProcedureFlightPlanMapper procedureFlightPlanMapper,
            ProcedureSpawnSupport procedureSpawnSupport) {
        this.scenarioService = scenarioService;
        this.aircraftRepository = aircraftRepository;
        this.flightPlanConverter = flightPlanConverter;
        this.airportCatalog = airportCatalog;
        this.runwayCatalog = runwayCatalog;
        this.procedureCatalog = procedureCatalog;
        this.procedureFlightPlanMapper = procedureFlightPlanMapper;
        this.procedureSpawnSupport = procedureSpawnSupport;
    }

    @Operation(
            summary = "Spawn aircraft with flight plan",
            description = "Creates a new aircraft with initial position and flight plan. Fix names in route must exist in waypoints.json. T09 sector: KOITO, UNAGI, BOKJO, AOIKU."
    )
    @PostMapping(path = "/spawn-with-flightplan", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> spawnWithFlightPlan(
            @io.swagger.v3.oas.annotations.parameters.RequestBody(
                    content = @Content(
                            mediaType = "application/json",
                            examples = @ExampleObject(
                                    name = "Minimal",
                                    value = "{\"flightPlan\":{\"callsign\":\"TEST01\",\"aircraftType\":\"B738\",\"departureAirport\":\"RJTT\",\"arrivalAirport\":\"RJAA\",\"cruiseAltitude\":10000,\"cruiseSpeed\":250,\"route\":[{\"fix\":\"KOITO\",\"action\":\"CONTINUE\"},{\"fix\":\"UNAGI\",\"action\":\"CONTINUE\"}]},\"initialPosition\":{\"latitude\":34.405,\"longitude\":138.60,\"altitude\":5000,\"heading\":270,\"groundSpeed\":250,\"verticalSpeed\":0}}"
                            )
                    )
            )
            @Valid @RequestBody SpawnWithFlightPlanDto dto) {
        if (dto.initialPosition() == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "initialPosition is required"));
        }
        Callsign callsign = new Callsign(dto.flightPlan().callsign());
        if (aircraftRepository.isAircraftExist(callsign)) {
            throw new AircraftConflictException(callsign.toString());
        }

        ProcedureSpawnSupport.ResolveResult resolved = procedureSpawnSupport.resolve(dto);
        if (resolved.kind() == ProcedureSpawnSupport.ResolveKind.NOT_FOUND) {
            return ResponseEntity.notFound().build();
        }
        if (resolved.kind() == ProcedureSpawnSupport.ResolveKind.BAD_REQUEST) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", resolved.message()));
        }

        CommercialAircraft aircraft = createAircraftWithInitialPosition(dto.flightPlan(), dto.initialPosition());
        if (resolved.kind() == ProcedureSpawnSupport.ResolveKind.OK) {
            procedureSpawnSupport.apply(aircraft, resolved.mapped());
        } else {
            FlightPlan flightPlan = flightPlanConverter.toDomain(dto.flightPlan());
            aircraft.setFlightPlan(flightPlan);
        }

        scenarioService.spawnAircraft(aircraft);

        logger.info("Aircraft spawned with flight plan: {}", callsign);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign.toString(),
                "message", "Aircraft spawned with flight plan"
        ));
    }

    @Operation(
            summary = "Assign SID/STAR procedure",
            description = "Maps an assignable RJTT RNAV STAR or VAMOS FOUR SID (optional enroute transition) "
                    + "onto the aircraft flight plan. VISIP and published holds are not flown. "
                    + "Path-table KIAS is not applied as ground speed."
    )
    @PostMapping(path = "/{callsign}/assign-procedure", consumes = "application/json")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AssignProcedureResponseDto.class)))
    public ResponseEntity<Map<String, Object>> assignProcedure(
            @PathVariable String callsign,
            @Valid @RequestBody AssignProcedureRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var primaryOpt = procedureCatalog.findById(request.procedureId());
        if (primaryOpt.isEmpty() || !primaryOpt.get().isAssignablePrimary()) {
            return ResponseEntity.notFound().build();
        }
        InstrumentProcedure primary = primaryOpt.get();
        java.util.Optional<InstrumentProcedure> transition = java.util.Optional.empty();
        if (request.transitionId() != null && !request.transitionId().isBlank()) {
            var transitionOpt = procedureCatalog.findById(request.transitionId().trim());
            if (transitionOpt.isEmpty()) {
                return ResponseEntity.notFound().build();
            }
            transition = transitionOpt;
        }

        ProcedureFlightPlanMapper.MappedProcedureRoute mapped;
        try {
            mapped = procedureFlightPlanMapper.map(
                    new Callsign(callsign),
                    primary,
                    transition,
                    request.cruiseAltitude(),
                    request.cruiseSpeed());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", ex.getMessage()));
        }

        Aircraft aircraft = aircraftRepository.findByCallsign(new Callsign(callsign));
        AircraftBase base = (AircraftBase) aircraft;
        base.assignProcedureRoute(mapped.flightPlan(), mapped.vaConstraint());

        logger.info(
                "Procedure {} (transition={}) assigned to {} waypoints={}",
                primary.id(),
                request.transitionId(),
                callsign,
                mapped.waypointNames());

        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("callsign", callsign);
        body.put("procedureId", primary.id());
        if (request.transitionId() != null && !request.transitionId().isBlank()) {
            body.put("transitionId", request.transitionId().trim());
        }
        body.put("waypoints", mapped.waypointNames());
        body.put("navigationMode", base.getNavigationMode().name());
        body.put("procedureVaActive", base.isProcedureVaActive());
        if (base.isProcedureVaActive()) {
            body.put("procedureVaCourseTrueDeg", base.getProcedureVaCourseTrueDeg());
            body.put("procedureVaAltitudeFt", base.getProcedureVaAltitudeFt());
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping(path = "/{callsign}/flightplan", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> assignFlightPlan(
            @PathVariable String callsign,
            @Valid @RequestBody FlightPlanDto flightPlanDto) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }

        FlightPlanDto dtoWithCallsign = new FlightPlanDto(
                callsign,
                flightPlanDto.aircraftType(),
                flightPlanDto.departureAirport(),
                flightPlanDto.arrivalAirport(),
                flightPlanDto.cruiseAltitude(),
                flightPlanDto.cruiseSpeed(),
                flightPlanDto.route()
        );
        FlightPlan flightPlan = flightPlanConverter.toDomain(dtoWithCallsign);
        Aircraft aircraft = aircraftRepository.findByCallsign(new Callsign(callsign));
        ((AircraftBase) aircraft).setFlightPlan(flightPlan);

        logger.info("Flight plan assigned to: {}", callsign);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign,
                "message", "Flight plan assigned"
        ));
    }

    @Operation(
            summary = "Direct aircraft to fix",
            description = "Instructs aircraft to fly direct to the specified fix. Set resumeFlightPlan=true to resume flight plan after reaching the fix."
    )
    @PostMapping(path = "/{callsign}/direct-to", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> directTo(
            @PathVariable String callsign,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(
                    content = @Content(
                            mediaType = "application/json",
                            examples = @ExampleObject(value = "{\"fixName\":\"UNAGI\",\"resumeFlightPlan\":true}")
                    )
            )
            @Valid @RequestBody DirectToRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.directToFix(new Callsign(callsign), request.fixName(), request.resumeFlightPlan());

        logger.info("Direct to {} for {} (resume={})", request.fixName(), callsign, request.resumeFlightPlan());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign,
                "targetFix", request.fixName(),
                "navigationMode", "DIRECT_TO"
        ));
    }

    @PostMapping(path = "/{callsign}/resume-navigation")
    public ResponseEntity<Map<String, Object>> resumeNavigation(@PathVariable String callsign) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.resumeNavigation(new Callsign(callsign));

        Aircraft aircraft = aircraftRepository.findByCallsign(new Callsign(callsign));
        String nextWaypoint = ((AircraftBase) aircraft).getFlightPlan() != null
                ? ((AircraftBase) aircraft).getFlightPlan()
                .getNextWaypoint(((AircraftBase) aircraft).getCurrentWaypointIndex())
                .map(FlightPlanWaypoint::getFixName)
                .orElse(null)
                : null;

        logger.info("Resume navigation for {} nextWaypoint={}", callsign, nextWaypoint);
        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("callsign", callsign);
        body.put("navigationMode", ((AircraftBase) aircraft).getNavigationMode().name());
        if (nextWaypoint != null) {
            body.put("nextWaypoint", nextWaypoint);
        }
        return ResponseEntity.ok(body);
    }

    @Operation(
            summary = "Set or clear a crossing altitude restriction",
            description = "Assigns, updates, or clears (constraint=NONE) an altitude restriction on the first remaining flight-plan waypoint matching fix (case-insensitive). Does not reset navigation mode or waypoint index.")
    @ApiResponse(
            responseCode = "200",
            content = @Content(schema = @Schema(implementation = AltitudeConstraintResponseDto.class)))
    @PostMapping(path = "/{callsign}/altitude-constraint", consumes = "application/json")
    public ResponseEntity<AltitudeConstraintResponseDto> setAltitudeConstraint(
            @PathVariable String callsign,
            @Valid @RequestBody AltitudeConstraintRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        AltitudeConstraint constraint = parseSupportedAltitudeConstraint(request.constraint());
        validateAltitudeFtForConstraint(constraint, request.altitudeFt());

        AltitudeConstraintUpdateResult result = scenarioService.updateAltitudeConstraint(
                new Callsign(callsign),
                request.fix().trim(),
                constraint,
                request.altitudeFt());

        logger.info(
                "Altitude constraint {} at {} for {} (altitudeFt={})",
                constraint,
                result.fix(),
                callsign,
                result.altitudeFt());
        return ResponseEntity.ok(AltitudeConstraintResponseDto.from(result));
    }

    private static AltitudeConstraint parseSupportedAltitudeConstraint(String raw) {
        String normalized = raw == null ? "" : raw.trim().toUpperCase().replace('-', '_');
        final AltitudeConstraint parsed;
        try {
            parsed = AltitudeConstraint.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new InvalidParameterException(
                    "constraint", raw, "must be AT, AT_OR_ABOVE, AT_OR_BELOW, or NONE");
        }
        if (parsed == AltitudeConstraint.BETWEEN) {
            throw new InvalidParameterException(
                    "constraint", raw, "BETWEEN is not supported");
        }
        return parsed;
    }

    private static void validateAltitudeFtForConstraint(
            AltitudeConstraint constraint, Integer altitudeFt) {
        if (constraint == AltitudeConstraint.NONE) {
            if (altitudeFt != null) {
                throw new InvalidParameterException(
                        "altitudeFt", altitudeFt, "must be omitted when constraint is NONE");
            }
            return;
        }
        if (altitudeFt == null) {
            throw new InvalidParameterException(
                    "altitudeFt", null, "required when constraint is " + constraint.name());
        }
    }

    @Operation(
            summary = "Hold at fix",
            description = "Instructs the aircraft to hold at the specified fix. Optional inboundCourseDeg (0 ≤ deg < 360), legMinutes or legNm (mutually exclusive; default 4.0 NM), turnDirection LEFT/RIGHT (default RIGHT), optional efcTime / eatTime as strict HHMM (0000–2359), and optional asPublished (when true, omitted inbound/turn/leg are filled from the published hold at fixName if present; otherwise historical defaults). Absent/null/false asPublished preserves historical RIGHT / 4.0 NM / fix-name-hash inbound without efcTime or eatTime."
    )
    @PostMapping(path = "/{callsign}/hold", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> holdAtFix(
            @PathVariable String callsign,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(
                    content = @Content(
                            mediaType = "application/json",
                            examples = {
                                    @ExampleObject(
                                            name = "CompatibleDefault",
                                            value = "{\"fixName\":\"ABENO\",\"turnDirection\":\"RIGHT\"}"),
                                    @ExampleObject(
                                            name = "LeftTimed",
                                            value = "{\"fixName\":\"ABENO\",\"inboundCourseDeg\":209,\"legMinutes\":1.5,\"turnDirection\":\"LEFT\"}"),
                                    @ExampleObject(
                                            name = "DistanceLeg",
                                            value = "{\"fixName\":\"ABENO\",\"inboundCourseDeg\":90,\"legNm\":7,\"turnDirection\":\"RIGHT\"}"),
                                    @ExampleObject(
                                            name = "WithEfcTime",
                                            value = "{\"fixName\":\"ABENO\",\"turnDirection\":\"RIGHT\",\"efcTime\":\"1430\"}"),
                                    @ExampleObject(
                                            name = "WithEatTime",
                                            value = "{\"fixName\":\"ABENO\",\"turnDirection\":\"RIGHT\",\"eatTime\":\"1445\"}"),
                                    @ExampleObject(
                                            name = "WithEfcAndEatTime",
                                            value = "{\"fixName\":\"ABENO\",\"turnDirection\":\"RIGHT\",\"efcTime\":\"1430\",\"eatTime\":\"1445\"}"),
                                    @ExampleObject(
                                            name = "AsPublished",
                                            value = "{\"fixName\":\"ELGAR\",\"asPublished\":true}")
                            }
                    )
            )
            @Valid @RequestBody HoldRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var fieldError = request.validationMessage();
        if (fieldError.isPresent()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", fieldError.get()
            ));
        }
        Aircraft aircraft = aircraftRepository.findByCallsign(new Callsign(callsign));
        Optional<PublishedHold> published = request.requestsAsPublished()
                ? procedureCatalog.findPublishedHoldByFix(request.fixName())
                : Optional.empty();
        final HoldTurnDirection turnDirection;
        try {
            turnDirection = resolveHoldTurnDirection(request, published);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "turnDirection must be LEFT or RIGHT"
            ));
        }
        Double inboundCourseDeg = resolveHoldInboundCourseDeg(request, published);
        HoldLeg leg = resolveHoldLeg(
                request,
                published,
                aircraft.getAircraftPosition().altitude.toDouble());
        String efcTime = request.resolvedEfcTime();
        String eatTime = request.resolvedEatTime();
        var instruction = new HoldInstruction(
                request.fixName(),
                turnDirection,
                inboundCourseDeg,
                leg,
                efcTime,
                eatTime
        );
        double groundSpeedKt = aircraft.getAircraftVector().groundSpeed.toDouble();
        if (instruction.leg() instanceof HoldLeg.TimedMinutes
                && groundSpeedKt < HoldingPatternGeometry.MIN_GROUND_SPEED_KT_FOR_TIMED_LEG) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "legMinutes requires ground speed ≥ 1 kt"
            ));
        }
        scenarioService.holdAtFix(new Callsign(callsign), instruction);
        logger.info(
                "Hold at {} for {} (turnDirection={}, inboundCourseDeg={}, legMinutes={}, legNm={}, efcTime={}, eatTime={}, asPublished={})",
                request.fixName(),
                callsign,
                turnDirection,
                inboundCourseDeg,
                request.legMinutes(),
                request.legNm(),
                efcTime,
                eatTime,
                request.asPublished());
        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("callsign", callsign);
        body.put("targetFix", request.fixName());
        body.put("navigationMode", "HOLDING");
        body.put("turnDirection", turnDirection.name());
        if (request.inboundCourseDeg() != null) {
            body.put("inboundCourseDeg", request.inboundCourseDeg());
        }
        if (request.legMinutes() != null) {
            body.put("legMinutes", request.legMinutes());
        }
        if (request.legNm() != null) {
            body.put("legNm", request.legNm());
        }
        if (efcTime != null) {
            body.put("efcTime", efcTime);
        }
        if (eatTime != null) {
            body.put("eatTime", eatTime);
        }
        return ResponseEntity.ok(body);
    }

    private static HoldTurnDirection resolveHoldTurnDirection(
            HoldRequestDto request, Optional<PublishedHold> published) {
        if (request.hasExplicitTurnDirection()) {
            return request.resolvedTurnDirection();
        }
        return published.map(PublishedHold::turnDirection).orElse(HoldTurnDirection.RIGHT);
    }

    private static Double resolveHoldInboundCourseDeg(
            HoldRequestDto request, Optional<PublishedHold> published) {
        if (request.inboundCourseDeg() != null) {
            return request.inboundCourseDeg();
        }
        return published.map(PublishedHold::inboundCourseTrueDeg).orElse(null);
    }

    private static HoldLeg resolveHoldLeg(
            HoldRequestDto request, Optional<PublishedHold> published, double altitudeFt) {
        if (request.hasExplicitLeg()) {
            return HoldLeg.fromRequest(request.legMinutes(), request.legNm());
        }
        if (published.isPresent()) {
            OptionalDouble minutes = published.get().legMinutesAtAltitudeFt(altitudeFt);
            if (minutes.isPresent()) {
                return new HoldLeg.TimedMinutes(minutes.getAsDouble());
            }
        }
        return HoldLeg.fromRequest(null, null);
    }

    @PostMapping(path = "/{callsign}/final-approach", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> joinFinalApproach(
            @PathVariable String callsign,
            @Valid @RequestBody FinalApproachRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var runwayDef = AirportIcao.parse(request.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, request.runwayDesignator()));
        if (runwayDef.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message",
                    "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        if (!runwayDef.get().usableForLanding()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message",
                    "Runway not usable for landing: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var runway = runwayCatalog.buildFinalApproachGeometry(runwayDef.get());
        if (runway.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var geom = runway.get();
        String interceptLabel = request.airportIcao() + "/" + request.runwayDesignator() + "-FA";
        try {
            scenarioService.joinFinalApproach(
                    new Callsign(callsign),
                    geom.interceptLatitude(),
                    geom.interceptLongitude(),
                    interceptLabel,
                    geom.approachCourseHeading());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign,
                "navigationMode", "DIRECT_TO",
                "interceptLabel", interceptLabel,
                "approachCourseHeading", geom.approachCourseHeading()));
    }

    @PostMapping(path = "/{callsign}/go-around", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> goAround(
            @PathVariable String callsign,
            @Valid @RequestBody GoAroundRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var runway = AirportIcao.parse(request.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, request.runwayDesignator()));
        if (runway.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var rwy = runway.get();
        try {
            scenarioService.goAround(
                    new Callsign(callsign),
                    rwy.thresholdLatitude(),
                    rwy.thresholdLongitude(),
                    rwy.heading(),
                    request.climbAltitudeFt());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign,
                "navigationMode", "HEADING",
                "goAround", true,
                "heading", rwy.heading(),
                "climbAltitudeFt", request.climbAltitudeFt()));
    }

    @PostMapping(path = "/{callsign}/depart", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> depart(
            @PathVariable String callsign,
            @Valid @RequestBody DepartRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var runway = AirportIcao.parse(request.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, request.runwayDesignator()));
        if (runway.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var endpoints = runwayCatalog.resolveDepartureEndpoints(runway.get());
        if (endpoints.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var dep = endpoints.get();
        try {
            scenarioService.depart(
                    new Callsign(callsign),
                    dep.startLatitude(),
                    dep.startLongitude(),
                    dep.startElevationFt(),
                    dep.runwayHeadingDeg(),
                    dep.derElevationFt(),
                    request.initialHeadingDeg(),
                    request.climbAltitudeFt());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", ex.getMessage()));
        }
        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("callsign", callsign);
        body.put("navigationMode", "HEADING");
        body.put("initialClimb", true);
        body.put("heading", dep.runwayHeadingDeg());
        body.put("climbAltitudeFt", request.climbAltitudeFt());
        if (request.initialHeadingDeg() != null) {
            body.put("initialHeadingDeg", request.initialHeadingDeg());
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping(path = "/{callsign}/tower-handoff", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> towerHandoff(
            @PathVariable String callsign,
            @Valid @RequestBody TowerHandoffRequestDto request) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }
        var runway = AirportIcao.parse(request.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, request.runwayDesignator()));
        if (runway.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Runway not found: " + request.airportIcao() + " " + request.runwayDesignator()));
        }
        var rwy = runway.get();
        try {
            scenarioService.handOffToTower(
                    new Callsign(callsign),
                    rwy.thresholdLatitude(),
                    rwy.thresholdLongitude());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "callsign", callsign,
                "towerHandoff", true,
                "heading", rwy.heading()));
    }

    @GetMapping(path = "/{callsign}/flightplan", produces = "application/json")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = FlightPlanStatusDto.class)))
    public ResponseEntity<Map<String, Object>> getFlightPlan(@PathVariable String callsign) {
        if (!aircraftRepository.isAircraftExist(new Callsign(callsign))) {
            throw new AircraftNotFoundException(callsign);
        }

        Aircraft aircraft = aircraftRepository.findByCallsign(new Callsign(callsign));
        AircraftBase base = (AircraftBase) aircraft;
        FlightPlan plan = base.getFlightPlan();

        if (plan == null) {
            return ResponseEntity.ok(Map.of(
                    "callsign", callsign,
                    "navigationMode", base.getNavigationMode().name(),
                    "hasFlightPlan", false
            ));
        }

        List<String> remainingWaypoints = plan.getWaypoints().stream()
                .skip(base.getCurrentWaypointIndex())
                .map(FlightPlanWaypoint::getFixName)
                .collect(Collectors.toList());

        String currentWaypoint = plan.getNextWaypoint(base.getCurrentWaypointIndex())
                .map(FlightPlanWaypoint::getFixName)
                .orElse(null);

        List<Map<String, Object>> route = plan.getWaypoints().stream()
                .skip(base.getCurrentWaypointIndex())
                .map(wp -> {
                    Map<String, Object> point = new HashMap<>();
                    point.put("fix", wp.getFixName());
                    point.put("latitude", wp.getPosition().latitude.toDouble());
                    point.put("longitude", wp.getPosition().longitude.toDouble());
                    if (wp.getTargetAltitude() != null) {
                        point.put("altitude", (int) wp.getTargetAltitude().toDouble());
                    }
                    if (wp.getAltitudeConstraint() != null) {
                        point.put("constraint", wp.getAltitudeConstraint().name());
                    }
                    return point;
                })
                .collect(Collectors.toList());

        Map<String, Object> body = new HashMap<>();
        body.put("callsign", callsign);
        body.put("navigationMode", base.getNavigationMode().name());
        body.put("currentWaypointIndex", base.getCurrentWaypointIndex());
        body.put("currentWaypoint", currentWaypoint);
        body.put("remainingWaypoints", remainingWaypoints);
        body.put("route", route);
        body.put("departureAirport", plan.getDepartureAirport().map(AirportIcao::value).orElse(""));
        body.put("arrivalAirport", plan.getArrivalAirport().map(AirportIcao::value).orElse(""));
        body.put("hasFlightPlan", true);
        body.put("procedureVaActive", base.isProcedureVaActive());
        return ResponseEntity.ok(body);
    }

    private CommercialAircraft createAircraftWithInitialPosition(FlightPlanDto fpDto, InitialPositionDto pos) {
        // null defaults to RJTT/RJAA; blank/empty stay empty (main parity).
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
}
