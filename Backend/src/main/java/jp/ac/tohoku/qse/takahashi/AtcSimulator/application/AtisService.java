package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.UnknownAirportException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.AirportDirectory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atis.AtisTextComposer;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;

public class AtisService {

    private static final char DEFAULT_IDENT = 'A';
    private static final String DEFAULT_RUNWAY = "16R";
    /** Session-start revision; bumps when that airport's GET representation actually changes. */
    private static final int INITIAL_REVISION = 0;

    private final AirportDirectory airportDirectory;
    private final ConcurrentHashMap<AirportIcao, AirportAtisState> states = new ConcurrentHashMap<>();
    private UniformWind sessionWind = UniformWind.missing();

    public AtisService(AirportDirectory airportDirectory) {
        this.airportDirectory = airportDirectory;
        for (AirportIcao icao : catalogAirportIcaos()) {
            ensureDefault(icao);
        }
    }

    public UniformWind getSessionWind() {
        return sessionWind;
    }

    public void resetToDefaults() {
        states.clear();
        sessionWind = UniformWind.missing();
        for (AirportIcao icao : catalogAirportIcaos()) {
            ensureDefault(icao);
        }
    }

    public List<Map<String, Object>> getAllAtis() {
        List<Map<String, Object>> result = new ArrayList<>();
        for (AirportIcao icao : catalogAirportIcaos()) {
            result.add(toApiMap(icao, ensureDefault(icao)));
        }
        return result;
    }

    public Map<String, Object> getAtis(AirportIcao icao) {
        if (!isAtisAirport(icao)) {
            throw new UnknownAirportException(icao.value());
        }
        return toApiMap(icao, ensureDefault(icao));
    }

    public int currentRevision(AirportIcao icao) {
        return ensureDefault(icao).revision();
    }

    public Map<String, Object> updateAtis(AirportIcao icao, String runwayInUse, Character informationIdent) {
        return updateAtis(icao, runwayInUse, informationIdent, WindUpdate.absent(), QnhUpdate.absent());
    }

    public Map<String, Object> updateAtis(
            AirportIcao icao,
            String runwayInUse,
            Character informationIdent,
            WindUpdate windUpdate) {
        return updateAtis(icao, runwayInUse, informationIdent, windUpdate, QnhUpdate.absent());
    }

    public Map<String, Object> updateAtis(
            AirportIcao icao,
            String runwayInUse,
            Character informationIdent,
            WindUpdate windUpdate,
            QnhUpdate qnhUpdate) {
        if (!isAtisAirport(icao)) {
            throw new UnknownAirportException(icao.value());
        }
        String runway = runwayInUse == null ? "" : runwayInUse.toUpperCase(Locale.ROOT).trim();
        if (runwaysOf(icao).stream().noneMatch(r -> r.designator().equals(runway))) {
            throw new IllegalArgumentException("Unknown runway: " + runway + " at " + icao.value());
        }
        WindUpdate wind = windUpdate != null ? windUpdate : WindUpdate.absent();
        QnhUpdate qnh = qnhUpdate != null ? qnhUpdate : QnhUpdate.absent();
        boolean windChanged = applyWindUpdate(wind);

        if (windChanged) {
            for (AirportIcao airport : catalogAirportIcaos()) {
                AirportAtisState current = ensureDefault(airport);
                char nextIdent = resolveIdentAfterWindChange(airport, icao, informationIdent, current);
                String runwayForState = airport.equals(icao) ? runway : current.runwayInUse();
                Integer qnhForState = airport.equals(icao)
                        ? resolveNextQnh(current.qnhHpa(), qnh)
                        : current.qnhHpa();
                // Shared wind changes every airport's GET wind fields and composed text.
                states.put(
                        airport,
                        new AirportAtisState(
                                runwayForState, nextIdent, qnhForState, current.revision() + 1));
            }
        } else {
            AirportAtisState current = ensureDefault(icao);
            Integer nextQnh = resolveNextQnh(current.qnhHpa(), qnh);
            boolean qnhChanged = !Objects.equals(current.qnhHpa(), nextQnh);
            char nextIdent = resolveIdentForAirportOnly(
                    runway, informationIdent, current, qnhChanged);
            boolean representationChanged = !current.runwayInUse().equals(runway)
                    || current.informationIdent() != nextIdent
                    || !Objects.equals(current.qnhHpa(), nextQnh);
            int nextRevision = representationChanged ? current.revision() + 1 : current.revision();
            states.put(icao, new AirportAtisState(runway, nextIdent, nextQnh, nextRevision));
        }
        return toApiMap(icao, ensureDefault(icao));
    }

    private boolean applyWindUpdate(WindUpdate windUpdate) {
        return switch (windUpdate.kind()) {
            case ABSENT -> false;
            case CLEAR -> {
                UniformWind cleared = UniformWind.missing();
                if (sessionWind.sameObservation(cleared)) {
                    yield false;
                }
                sessionWind = cleared;
                yield true;
            }
            case SET -> {
                UniformWind next = windUpdate.wind();
                if (sessionWind.sameObservation(next)) {
                    yield false;
                }
                sessionWind = next;
                yield true;
            }
        };
    }

    private static Integer resolveNextQnh(Integer currentQnh, QnhUpdate qnhUpdate) {
        return switch (qnhUpdate.kind()) {
            case ABSENT -> currentQnh;
            case CLEAR -> null;
            case SET -> qnhUpdate.qnhHpa();
        };
    }

    private char resolveIdentAfterWindChange(
            AirportIcao airport, AirportIcao targetIcao, Character informationIdent, AirportAtisState current) {
        if (airport.equals(targetIcao) && informationIdent != null) {
            char next = Character.toUpperCase(informationIdent);
            if (next < 'A' || next > 'Z') {
                throw new IllegalArgumentException("informationIdent must be A-Z");
            }
            return next;
        }
        return AtisTextComposer.nextIdent(current.informationIdent());
    }

    private char resolveIdentForAirportOnly(
            String runway,
            Character informationIdent,
            AirportAtisState current,
            boolean qnhChanged) {
        if (informationIdent != null) {
            char next = Character.toUpperCase(informationIdent);
            if (next < 'A' || next > 'Z') {
                throw new IllegalArgumentException("informationIdent must be A-Z");
            }
            return next;
        }
        boolean runwayChanged = !current.runwayInUse().equals(runway);
        if (runwayChanged || qnhChanged) {
            return AtisTextComposer.nextIdent(current.informationIdent());
        }
        return current.informationIdent();
    }

    private AirportAtisState ensureDefault(AirportIcao icao) {
        return states.computeIfAbsent(icao, key -> {
            String runway = runwaysOf(key).stream()
                    .map(RunwayDefinition::designator)
                    .filter(DEFAULT_RUNWAY::equals)
                    .findFirst()
                    .orElseGet(() -> runwaysOf(key).stream()
                            .findFirst()
                            .map(RunwayDefinition::designator)
                            .orElse(DEFAULT_RUNWAY));
            return new AirportAtisState(runway, DEFAULT_IDENT, null, INITIAL_REVISION);
        });
    }

    private Map<String, Object> toApiMap(AirportIcao icao, AirportAtisState state) {
        Airport airport = airportDirectory.find(icao).orElseThrow();
        String name = airport.name();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("airportIcao", icao.value());
        map.put("airportName", name);
        map.put("runwayInUse", state.runwayInUse());
        map.put("informationIdent", String.valueOf(state.informationIdent()));
        map.put(
                "text",
                AtisTextComposer.compose(
                        name,
                        icao,
                        state.informationIdent(),
                        state.runwayInUse(),
                        sessionWind,
                        state.qnhHpa()));
        boolean windAvailable = !sessionWind.isMissing();
        map.put("windAvailable", windAvailable);
        if (windAvailable) {
            sessionWind.directionDeg().ifPresent(deg -> map.put("windDirectionDeg", deg));
            sessionWind.speedKt().ifPresent(kt -> map.put("windSpeedKt", kt));
        }
        boolean qnhAvailable = state.qnhHpa() != null;
        map.put("qnhAvailable", qnhAvailable);
        if (qnhAvailable) {
            map.put("qnhHpa", state.qnhHpa());
        }
        List<String> available = runwaysOf(icao).stream()
                .map(RunwayDefinition::designator)
                .toList();
        map.put("availableRunways", available);
        map.put("revision", state.revision());
        return map;
    }

    private List<AirportIcao> catalogAirportIcaos() {
        return airportDirectory.all().stream()
                .filter(a -> !a.runways().isEmpty())
                .map(Airport::icao)
                .toList();
    }

    private boolean isAtisAirport(AirportIcao icao) {
        return airportDirectory.find(icao).filter(a -> !a.runways().isEmpty()).isPresent();
    }

    private List<RunwayDefinition> runwaysOf(AirportIcao icao) {
        return airportDirectory.find(icao).map(Airport::runways).orElse(List.of());
    }

    private record AirportAtisState(
            String runwayInUse, char informationIdent, Integer qnhHpa, int revision) {
    }
}
