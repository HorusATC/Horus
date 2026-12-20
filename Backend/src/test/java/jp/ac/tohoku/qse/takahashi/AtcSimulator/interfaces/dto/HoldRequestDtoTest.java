package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class HoldRequestDtoTest {

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t", "  "})
    @DisplayName("blank or null efcTime is treated as omitted")
    void resolvedEfcTime_omitsBlank(String efcTime) {
        var dto = new HoldRequestDto("ABENO", "RIGHT", null, null, null, efcTime);
        assertThat(dto.resolvedEfcTime()).isNull();
        assertThat(dto.validationMessage()).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"0000", "0930", "1430", "2359", " 1430 "})
    @DisplayName("valid HHMM efcTime is accepted after trim")
    void resolvedEfcTime_acceptsValidHhmm(String efcTime) {
        var dto = new HoldRequestDto("ABENO", "RIGHT", null, null, null, efcTime);
        assertThat(dto.resolvedEfcTime()).isEqualTo(efcTime.trim());
        assertThat(dto.validationMessage()).isEmpty();
    }

    @ParameterizedTest(name = "invalid efcTime={0}")
    @MethodSource("invalidEfcTimes")
    @DisplayName("invalid efcTime yields validation message")
    void validationMessage_rejectsInvalidEfc(String efcTime) {
        var dto = new HoldRequestDto("ABENO", "RIGHT", null, null, null, efcTime);
        assertThat(dto.validationMessage()).isPresent();
        assertThat(dto.validationMessage().get()).containsIgnoringCase("efcTime");
    }

    private static Stream<Arguments> invalidEfcTimes() {
        return Stream.of(
                Arguments.of("2400"),
                Arguments.of("1460"),
                Arguments.of("14:30"),
                Arguments.of("930"),
                Arguments.of("abcd"),
                Arguments.of("-100"));
    }

    @Test
    @DisplayName("five-arg convenience constructor omits efcTime")
    void convenienceConstructor_omitsEfc() {
        var dto = new HoldRequestDto("ABENO", "RIGHT", 90.0, null, 4.0);
        assertThat(dto.efcTime()).isNull();
        assertThat(dto.resolvedEfcTime()).isNull();
    }
}
