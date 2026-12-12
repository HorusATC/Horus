package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign;

import java.util.Objects;

/**
 * 航空機のコールサインを表す値オブジェクト
 */
public class Callsign {
    private final String callsign;

    public Callsign(String callsign){
        this.callsign = callsign;
    }

    public String getCallsign(){
        return this.callsign;
    }

    @Override
    public boolean equals(Object obj){
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        Callsign that = (Callsign) obj;
        return Objects.equals(callsign, that.callsign);
    }

    @Override
    public int hashCode() {
        return Objects.hash(callsign);
    }

    @Override
    public String toString(){
        return this.callsign;
    }
}
