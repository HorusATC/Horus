package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.ConflictAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.MsawAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.OperatorInput;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionEvent;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.WeatherAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.PROPERTY, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = SessionEventJson.OperatorInputJson.class, name = "OPERATOR_INPUT"),
    @JsonSubTypes.Type(value = SessionEventJson.ConflictAlertChangeJson.class, name = "CONFLICT_ALERT_CHANGE"),
    @JsonSubTypes.Type(value = SessionEventJson.MsawAlertChangeJson.class, name = "MSAW_ALERT_CHANGE"),
    @JsonSubTypes.Type(value = SessionEventJson.WeatherAlertChangeJson.class, name = "WEATHER_ALERT_CHANGE")
})
public sealed interface SessionEventJson
        permits SessionEventJson.OperatorInputJson,
                SessionEventJson.ConflictAlertChangeJson,
                SessionEventJson.MsawAlertChangeJson,
                SessionEventJson.WeatherAlertChangeJson {

    long simTimeSeconds();

    Instant wallTime();

    static SessionEventJson from(SessionEvent event) {
        return switch (event) {
            case OperatorInput o -> new OperatorInputJson(
                    o.simTime().seconds(),
                    o.wallTime(),
                    o.method(),
                    o.pathPattern(),
                    o.path(),
                    o.callsign().orElse(null),
                    o.status(),
                    o.body(),
                    o.bodyTruncated());
            case ConflictAlertChange c -> new ConflictAlertChangeJson(
                    c.simTime().seconds(),
                    c.wallTime(),
                    c.callsignA(),
                    c.callsignB(),
                    c.from(),
                    c.to(),
                    c.currentSeparationViolation());
            case MsawAlertChange m -> new MsawAlertChangeJson(
                    m.simTime().seconds(),
                    m.wallTime(),
                    m.callsign(),
                    m.from().orElse(null),
                    m.to().orElse(null));
            case WeatherAlertChange w -> {
                WeatherAlert from = w.from().orElse(null);
                WeatherAlert to = w.to().orElse(null);
                yield new WeatherAlertChangeJson(
                        w.simTime().seconds(),
                        w.wallTime(),
                        w.callsign(),
                        from == null ? null : from.intensity(),
                        from == null ? null : from.trigger(),
                        to == null ? null : to.intensity(),
                        to == null ? null : to.trigger());
            }
        };
    }

    record OperatorInputJson(
            long simTimeSeconds,
            Instant wallTime,
            HttpVerb method,
            String pathPattern,
            String path,
            String callsign,
            int status,
            String body,
            boolean bodyTruncated) implements SessionEventJson {}

    record ConflictAlertChangeJson(
            long simTimeSeconds,
            Instant wallTime,
            String callsignA,
            String callsignB,
            AlertLevel from,
            AlertLevel to,
            boolean currentSeparationViolation) implements SessionEventJson {}

    record MsawAlertChangeJson(
            long simTimeSeconds,
            Instant wallTime,
            String callsign,
            MsawAlertType from,
            MsawAlertType to) implements SessionEventJson {}

    record WeatherAlertChangeJson(
            long simTimeSeconds,
            Instant wallTime,
            String callsign,
            WeatherCellIntensity fromIntensity,
            WeatherAlertTrigger fromTrigger,
            WeatherCellIntensity toIntensity,
            WeatherAlertTrigger toTrigger) implements SessionEventJson {}
}
