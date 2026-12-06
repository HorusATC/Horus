package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.ConflictAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.MsawAlertChange;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.OperatorInput;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionEvent;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.PROPERTY, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = SessionEventJson.OperatorInputJson.class, name = "OPERATOR_INPUT"),
    @JsonSubTypes.Type(value = SessionEventJson.ConflictAlertChangeJson.class, name = "CONFLICT_ALERT_CHANGE"),
    @JsonSubTypes.Type(value = SessionEventJson.MsawAlertChangeJson.class, name = "MSAW_ALERT_CHANGE")
})
public sealed interface SessionEventJson
        permits SessionEventJson.OperatorInputJson,
                SessionEventJson.ConflictAlertChangeJson,
                SessionEventJson.MsawAlertChangeJson {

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
}
