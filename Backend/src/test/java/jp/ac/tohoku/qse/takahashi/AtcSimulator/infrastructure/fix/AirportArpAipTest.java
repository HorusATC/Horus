package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils;

class AirportArpAipTest {

    private static final Pattern DMS = Pattern.compile(
            "^(\\d{2,3})(\\d{2})(\\d{2}(?:\\.\\d+)?)([NSEW])$");
    private static final double MAX_ARP_TO_THRESHOLD_KM = 10.0;

    @Test
    void oracleIcaoSetMatchesCatalog() throws Exception {
        Map<AirportIcao, String> oracle = loadOracle();
        AirportCatalog catalog = new AirportCatalog(new RunwayCatalog());
        assertThat(catalog.all().stream().map(Airport::icao).toList())
                .containsExactlyInAnyOrderElementsOf(oracle.keySet());
    }

    @Test
    void catalogArpMatchesOracleExactly() throws Exception {
        Map<AirportIcao, String> oracle = loadOracle();
        AirportCatalog catalog = new AirportCatalog(new RunwayCatalog());
        for (Airport airport : catalog.all()) {
            String ad22 = oracle.get(airport.icao());
            assertThat(ad22).as(airport.icao().value()).isNotNull();
            double[] expected = parseAd22(ad22);
            assertThat(airport.arp().latitude())
                    .as(airport.icao().value() + " lat")
                    .isEqualTo(expected[0]);
            assertThat(airport.arp().longitude())
                    .as(airport.icao().value() + " lon")
                    .isEqualTo(expected[1]);
        }
    }

    @Test
    void airportsWithRunwaysHaveArpWithinTenKmOfEveryThreshold() {
        AirportCatalog catalog = new AirportCatalog(new RunwayCatalog());
        List<String> violations = new ArrayList<>();
        for (Airport airport : catalog.all()) {
            if (airport.runways().isEmpty()) {
                continue;
            }
            for (RunwayDefinition runway : airport.runways()) {
                double km = PositionUtils.calculateApproximateDistance(
                        airport.arp().latitude(),
                        airport.arp().longitude(),
                        runway.thresholdLatitude(),
                        runway.thresholdLongitude());
                if (km > MAX_ARP_TO_THRESHOLD_KM) {
                    violations.add(airport.icao().value() + " " + runway.designator() + " " + km);
                }
            }
        }
        assertThat(violations).isEmpty();
    }

    private static Map<AirportIcao, String> loadOracle() throws Exception {
        Map<AirportIcao, String> rows = new LinkedHashMap<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                new ClassPathResource("aip/airport-arp-aip.csv").getInputStream(), StandardCharsets.UTF_8))) {
            String header = reader.readLine();
            assertThat(header).isEqualTo("icao,ad22");
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isBlank()) {
                    continue;
                }
                int comma = line.indexOf(',');
                AirportIcao icao = AirportIcao.of(line.substring(0, comma));
                String ad22 = line.substring(comma + 1).trim();
                if (ad22.startsWith("\"") && ad22.endsWith("\"")) {
                    ad22 = ad22.substring(1, ad22.length() - 1).replace("\"\"", "\"");
                }
                rows.put(icao, ad22);
            }
        }
        return rows;
    }

    private static double[] parseAd22(String ad22) {
        String normalized = ad22.replace('/', ' ').trim().replaceAll("\\s+", " ");
        String[] parts = normalized.split(" ");
        assertThat(parts).as(ad22).hasSize(2);
        return new double[] {dmsToDegrees(parts[0]), dmsToDegrees(parts[1])};
    }

    private static double dmsToDegrees(String token) {
        Matcher matcher = DMS.matcher(token);
        assertThat(matcher.matches()).as(token).isTrue();
        BigDecimal degrees = new BigDecimal(matcher.group(1));
        BigDecimal minutes = new BigDecimal(matcher.group(2));
        BigDecimal seconds = new BigDecimal(matcher.group(3));
        BigDecimal value = degrees
                .add(minutes.divide(BigDecimal.valueOf(60), 20, RoundingMode.HALF_UP))
                .add(seconds.divide(BigDecimal.valueOf(3600), 20, RoundingMode.HALF_UP));
        if ("S".equals(matcher.group(4)) || "W".equals(matcher.group(4))) {
            value = value.negate();
        }
        return value.setScale(4, RoundingMode.HALF_UP).doubleValue();
    }
}
