package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils;

class AirportArpProximityTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final double MAX_ARP_TO_THRESHOLD_KM = 10.0;

    /** AIP Japan RJAF AD 2.2 ARP 361000N 1375522E. */
    private static final double RJAF_ARP_LAT = 36.1667;
    private static final double RJAF_ARP_LON = 137.9228;

    @Test
    void rjafArpMatchesAipAd22() throws Exception {
        JsonNode airports = loadAirports();
        JsonNode rjaf = null;
        for (JsonNode airport : airports) {
            if ("RJAF".equals(airport.path("icaoCode").asText())) {
                rjaf = airport;
                break;
            }
        }
        assertThat(rjaf).isNotNull();
        assertThat(rjaf.path("latitude").asDouble()).isEqualTo(RJAF_ARP_LAT);
        assertThat(rjaf.path("longitude").asDouble()).isEqualTo(RJAF_ARP_LON);
        assertThat(rjaf.path("longitude").asDouble()).isNotEqualTo(136.2239);
    }

    @Test
    void airportsWithRunwaysHaveArpWithinTenKmOfEveryThreshold() throws Exception {
        Map<String, double[]> arpByIcao = new LinkedHashMap<>();
        for (JsonNode airport : loadAirports()) {
            String icao = airport.path("icaoCode").asText();
            arpByIcao.put(icao, new double[] {
                    airport.path("latitude").asDouble(),
                    airport.path("longitude").asDouble()
            });
        }

        Map<String, List<double[]>> thresholdsByIcao = new TreeMap<>();
        for (JsonNode runway : loadRunways()) {
            String icao = runway.path("airportIcao").asText();
            thresholdsByIcao
                    .computeIfAbsent(icao, ignored -> new ArrayList<>())
                    .add(new double[] {
                            runway.path("thresholdLatitude").asDouble(),
                            runway.path("thresholdLongitude").asDouble()
                    });
        }

        List<String> violations = new ArrayList<>();
        for (Map.Entry<String, List<double[]>> entry : thresholdsByIcao.entrySet()) {
            String icao = entry.getKey();
            double[] arp = arpByIcao.get(icao);
            if (arp == null) {
                violations.add(icao + ": missing ARP in airports.json");
                continue;
            }
            for (double[] threshold : entry.getValue()) {
                double km = PositionUtils.calculateApproximateDistance(
                        arp[0], arp[1], threshold[0], threshold[1]);
                if (km > MAX_ARP_TO_THRESHOLD_KM) {
                    violations.add(String.format(
                            "%s: ARP (%.4f,%.4f) is %.3f km from threshold (%.6f,%.6f)",
                            icao, arp[0], arp[1], km, threshold[0], threshold[1]));
                }
            }
        }

        assertThat(violations).isEmpty();
    }

    private static JsonNode loadAirports() throws Exception {
        try (InputStream in = new ClassPathResource("fix/airports.json").getInputStream()) {
            return MAPPER.readTree(in).path("airports");
        }
    }

    private static JsonNode loadRunways() throws Exception {
        try (InputStream in = new ClassPathResource("fix/runways.json").getInputStream()) {
            return MAPPER.readTree(in).path("runways");
        }
    }
}
