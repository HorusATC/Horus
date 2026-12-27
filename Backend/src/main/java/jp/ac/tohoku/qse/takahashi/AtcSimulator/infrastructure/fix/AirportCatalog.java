package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;

import org.springframework.core.io.ClassPathResource;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.AirportDirectory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

public final class AirportCatalog implements AirportDirectory {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final Map<AirportIcao, Airport> byIcao;

    public AirportCatalog(RunwayCatalog runwayCatalog) {
        this(loadAirportRows(), runwayCatalog.getAllRunways());
    }

    public AirportCatalog(List<AirportRow> rows, List<RunwayDefinition> runways) {
        this.byIcao = Collections.unmodifiableMap(combine(rows, runways));
    }

    @Override
    public Optional<Airport> find(AirportIcao icao) {
        Objects.requireNonNull(icao, "icao");
        return Optional.ofNullable(byIcao.get(icao));
    }

    @Override
    public List<Airport> all() {
        return List.copyOf(byIcao.values());
    }

    public List<Map<String, Object>> toApiMaps() {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Airport airport : all()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("icaoCode", airport.icao().value());
            row.put("latitude", airport.arp().latitude());
            row.put("longitude", airport.arp().longitude());
            row.put("name", airport.name());
            airport.iata().ifPresent(iata -> row.put("iataCode", iata.value()));
            result.add(row);
        }
        return result;
    }

    static Map<AirportIcao, Airport> combine(List<AirportRow> rows, List<RunwayDefinition> runways) {
        Objects.requireNonNull(rows, "rows");
        Objects.requireNonNull(runways, "runways");

        Map<AirportIcao, List<RunwayDefinition>> runwaysByIcao = new HashMap<>();
        for (RunwayDefinition runway : runways) {
            runwaysByIcao.computeIfAbsent(runway.airportIcao(), k -> new ArrayList<>()).add(runway);
        }

        Set<AirportIcao> known = new HashSet<>();
        List<AirportIcao> duplicateIcaos = new ArrayList<>();
        for (AirportRow row : rows) {
            if (!known.add(row.icao())) {
                duplicateIcaos.add(row.icao());
            }
        }
        if (!duplicateIcaos.isEmpty()) {
            throw new IllegalStateException(
                    "Duplicate airport ICAO in airports.json: " + duplicateIcaos.stream().distinct().sorted().toList());
        }

        List<AirportIcao> unknownRunwayAirports = runwaysByIcao.keySet().stream()
                .filter(icao -> !known.contains(icao))
                .sorted()
                .toList();
        if (!unknownRunwayAirports.isEmpty()) {
            throw new IllegalStateException(
                    "runways.json references ICAO missing from airports.json: " + unknownRunwayAirports);
        }

        Map<String, AirportIcao> arpKeyToIcao = new HashMap<>();
        Map<AirportIcao, Airport> result = new TreeMap<>();
        for (AirportRow row : rows) {
            String arpKey = row.arp().latitude() + "," + row.arp().longitude();
            AirportIcao prior = arpKeyToIcao.put(arpKey, row.icao());
            if (prior != null) {
                throw new IllegalStateException(
                        "Duplicate ARP coordinates for airports " + prior + " and " + row.icao());
            }
            List<RunwayDefinition> airportRunways = runwaysByIcao.getOrDefault(row.icao(), List.of());
            Airport airport = new Airport(row.icao(), row.iata(), row.name(), row.arp(), airportRunways);
            result.put(row.icao(), airport);
        }
        return result;
    }

    private static List<AirportRow> loadAirportRows() {
        try (InputStream is = new ClassPathResource("fix/airports.json").getInputStream()) {
            JsonNode root = OBJECT_MAPPER.readTree(is);
            JsonNode airportsNode = root.get("airports");
            if (airportsNode == null || !airportsNode.isArray()) {
                throw new IllegalStateException("airports.json missing airports array");
            }
            List<AirportRow> rows = new ArrayList<>();
            for (JsonNode node : airportsNode) {
                AirportIcao icao = AirportIcao.of(node.get("icaoCode").asText());
                Optional<AirportIata> iata = Optional.empty();
                JsonNode iataNode = node.get("iataCode");
                if (iataNode != null && !iataNode.isNull() && !iataNode.asText().isBlank()) {
                    iata = Optional.of(AirportIata.of(iataNode.asText()));
                }
                String name = node.get("name").asText();
                GeoPoint arp = new GeoPoint(node.get("latitude").asDouble(), node.get("longitude").asDouble());
                rows.add(new AirportRow(icao, iata, name, arp));
            }
            return rows;
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load airports.json", e);
        }
    }

    public record AirportRow(AirportIcao icao, Optional<AirportIata> iata, String name, GeoPoint arp) {
    }
}
