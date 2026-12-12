package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class AirportCodesTest {

    @Test
    void ofAcceptsNormalizedIcao() {
        assertThat(AirportIcao.of("RJTT").value()).isEqualTo("RJTT");
    }

    @Test
    void ofRejectsLowercaseThreeFiveDigitsAndNull() {
        assertThatThrownBy(() -> AirportIcao.of("rjtt")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> AirportIcao.of("RJT")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> AirportIcao.of("RJTTX")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> AirportIcao.of("RJ1T")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> AirportIcao.of(null)).isInstanceOf(NullPointerException.class);
    }

    @Test
    void parseNormalizesAndRejectsNonAscii() {
        assertThat(AirportIcao.parse(" rjtt ")).contains(AirportIcao.of("RJTT"));
        assertThat(AirportIcao.parse("rjtı")).isEmpty();
        assertThat(AirportIcao.parse("")).isEmpty();
        assertThat(AirportIcao.parse(null)).isEmpty();
    }

    @Test
    void icaoIsComparable() {
        assertThat(AirportIcao.of("RJAA").compareTo(AirportIcao.of("RJTT"))).isLessThan(0);
    }

    @Test
    void iataOfAcceptsNormalized() {
        assertThat(AirportIata.of("HND").value()).isEqualTo("HND");
    }

    @Test
    void iataParseNormalizesAndRejectsShort() {
        assertThat(AirportIata.parse(" hnd ")).contains(AirportIata.of("HND"));
        assertThat(AirportIata.parse("HN")).isEmpty();
        assertThatThrownBy(() -> AirportIata.of("hnd")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void iataOfRejectsFourLetterCode() {
        assertThatThrownBy(() -> AirportIata.of("RJTT")).isInstanceOf(IllegalArgumentException.class);
        assertThat(AirportIata.parse("RJTT")).isEmpty();
    }

    @Test
    void iataOfRejectsDigit() {
        assertThatThrownBy(() -> AirportIata.of("H1D")).isInstanceOf(IllegalArgumentException.class);
        assertThat(AirportIata.parse("H1D")).isEmpty();
    }
}
