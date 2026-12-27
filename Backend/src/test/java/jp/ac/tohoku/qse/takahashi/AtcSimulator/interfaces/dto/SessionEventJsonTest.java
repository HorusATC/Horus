package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SimTime;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.WeatherAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;

class SessionEventJsonTest {

    private static final ObjectMapper MAPPER = JsonMapper.builder().findAndAddModules().build();
    private static final Instant WALL = Instant.parse("2026-12-27T00:00:00Z");

    @Test
    void weatherAlertChangeSerializesIntensityTriggerFieldsWithNullsWhenAbsent() throws Exception {
        WeatherAlert to = new WeatherAlert(WeatherCellIntensity.HEAVY, WeatherAlertTrigger.INSIDE);
        SessionEventJson json = SessionEventJson.from(new WeatherAlertChange(
                new SimTime(3), WALL, "JAL512", Optional.empty(), Optional.of(to)));

        String serialized = MAPPER.writeValueAsString(json);
        JsonNode node = MAPPER.readTree(serialized);
        assertThat(node.get("kind").asText()).isEqualTo("WEATHER_ALERT_CHANGE");
        assertThat(node.get("simTimeSeconds").asLong()).isEqualTo(3L);
        assertThat(MAPPER.treeToValue(node.get("wallTime"), Instant.class)).isEqualTo(WALL);
        assertThat(node.get("callsign").asText()).isEqualTo("JAL512");
        assertThat(node.get("fromIntensity").isNull()).isTrue();
        assertThat(node.get("fromTrigger").isNull()).isTrue();
        assertThat(node.get("toIntensity").asText()).isEqualTo("HEAVY");
        assertThat(node.get("toTrigger").asText()).isEqualTo("INSIDE");
        assertThat(serialized).contains("\"fromIntensity\":null");
        assertThat(serialized).contains("\"fromTrigger\":null");
    }

    @Test
    void weatherAlertChangeSerializesClearWithNullToFields() throws Exception {
        WeatherAlert from =
                new WeatherAlert(WeatherCellIntensity.MODERATE, WeatherAlertTrigger.PREDICTED);
        SessionEventJson json = SessionEventJson.from(new WeatherAlertChange(
                new SimTime(7), WALL, "ANA101", Optional.of(from), Optional.empty()));

        JsonNode node = MAPPER.readTree(MAPPER.writeValueAsString(json));
        assertThat(node.get("kind").asText()).isEqualTo("WEATHER_ALERT_CHANGE");
        assertThat(node.get("fromIntensity").asText()).isEqualTo("MODERATE");
        assertThat(node.get("fromTrigger").asText()).isEqualTo("PREDICTED");
        assertThat(node.get("toIntensity").isNull()).isTrue();
        assertThat(node.get("toTrigger").isNull()).isTrue();
    }
}
