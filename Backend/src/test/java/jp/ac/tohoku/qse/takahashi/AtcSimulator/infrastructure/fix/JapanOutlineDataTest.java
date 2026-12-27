package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

class JapanOutlineDataTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    @Test
    void classpathOutlineLoadsWithExpectedShapeBoundsAndPointCount() throws Exception {
        AtsRouteFixPositionRepository repository = new AtsRouteFixPositionRepository();
        JsonNode root = OBJECT_MAPPER.readTree(repository.getRouteInfo());
        JsonNode outline = root.get("japanOutline");

        assertThat(outline.isArray()).isTrue();
        assertThat(outline.size()).isGreaterThanOrEqualTo(10);

        int points = 0;
        double minLat = Double.POSITIVE_INFINITY;
        double maxLat = Double.NEGATIVE_INFINITY;
        double minLon = Double.POSITIVE_INFINITY;
        double maxLon = Double.NEGATIVE_INFINITY;

        for (JsonNode ring : outline) {
            assertThat(ring.isArray()).isTrue();
            assertThat(ring.size()).isGreaterThanOrEqualTo(3);
            for (JsonNode point : ring) {
                assertThat(point.isArray()).isTrue();
                assertThat(point.size()).isEqualTo(2);
                double lat = point.get(0).asDouble();
                double lon = point.get(1).asDouble();
                assertThat(lat).isBetween(20.0, 46.0);
                assertThat(lon).isBetween(122.0, 154.0);
                assertThat(inUlleungdoBox(lat, lon)).isFalse();
                assertThat(inBatanesClipBox(lat, lon)).isFalse();
                minLat = Math.min(minLat, lat);
                maxLat = Math.max(maxLat, lat);
                minLon = Math.min(minLon, lon);
                maxLon = Math.max(maxLon, lon);
                points++;
            }
        }

        assertThat(points).isBetween(3000, 10000);
        assertThat(minLat).isLessThan(25.0);
        assertThat(maxLat).isGreaterThan(43.0);
        assertThat(minLon).isLessThan(125.0);
        assertThat(maxLon).isGreaterThan(145.0);
    }

    private static boolean inUlleungdoBox(double lat, double lon) {
        return lat >= 37.2 && lat <= 37.85 && lon >= 130.4 && lon <= 131.2;
    }

    private static boolean inBatanesClipBox(double lat, double lon) {
        return lat < 22.5 && lon < 124.0;
    }
}
