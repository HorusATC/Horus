package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.Locale;
import java.util.stream.Collectors;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReportCalculator;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionSummary;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.TrackSample;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SessionEventJson;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SessionReportDto;

@RestController
@RequestMapping("/api/session")
public class SessionRecordingController {

    private static final String TRACKS_HEADER =
            "sim_time_s,callsign,lat_deg,lon_deg,alt_ft,gs_kt,hdg_deg,trk_deg,vs_fpm,squawk,risk_level,msaw";

    private static final ObjectMapper JSONL_MAPPER = JsonMapper.builder().findAndAddModules().build();

    private final SessionRecorder sessionRecorder;

    public SessionRecordingController(SessionRecorder sessionRecorder) {
        this.sessionRecorder = sessionRecorder;
    }

    @GetMapping(value = "/tracks.csv", produces = "text/csv;charset=UTF-8")
    public ResponseEntity<String> tracksCsv() {
        StringBuilder sb = new StringBuilder(TRACKS_HEADER);
        sb.append('\n');
        for (TrackSample sample : sessionRecorder.trackSamplesSnapshot()) {
            sb.append(formatSample(sample)).append('\n');
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv;charset=UTF-8")
                .body(sb.toString());
    }

    @GetMapping(value = "/events.jsonl", produces = "application/x-ndjson")
    public ResponseEntity<String> eventsJsonl() {
        String body = sessionRecorder.eventsSnapshot().stream()
                .map(SessionEventJson::from)
                .map(this::writeJson)
                .collect(Collectors.joining("\n"));
        if (!body.isEmpty()) {
            body = body + "\n";
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/x-ndjson"))
                .body(body);
    }

    @GetMapping(value = "/summary", produces = MediaType.APPLICATION_JSON_VALUE)
    public SessionSummary summary() {
        return sessionRecorder.summary();
    }

    @GetMapping(value = "/report", produces = MediaType.APPLICATION_JSON_VALUE)
    public SessionReportDto report() {
        return SessionReportDto.from(SessionReportCalculator.calculate(sessionRecorder.reportSnapshot()));
    }

    private String writeJson(SessionEventJson event) {
        try {
            return JSONL_MAPPER.writeValueAsString(event);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("failed to serialize session event", e);
        }
    }

    static String formatSample(TrackSample sample) {
        return String.join(
                ",",
                escapeCsv(Long.toString(sample.simTime().seconds())),
                escapeCsv(sample.callsign()),
                escapeCsv(String.format(Locale.ROOT, "%.6f", sample.latitudeDeg())),
                escapeCsv(String.format(Locale.ROOT, "%.6f", sample.longitudeDeg())),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.altitudeFt())),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.groundSpeedKt())),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.headingDeg())),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.trackDeg())),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.verticalSpeedFpm())),
                escapeCsv(sample.squawk() == null ? "" : sample.squawk()),
                escapeCsv(String.format(Locale.ROOT, "%.1f", sample.riskLevel())),
                escapeCsv(sample.msaw().map(Enum::name).orElse("")));
    }

    static String escapeCsv(String value) {
        String raw = value == null ? "" : value;
        boolean quote = raw.indexOf(',') >= 0
                || raw.indexOf('"') >= 0
                || raw.indexOf('\r') >= 0
                || raw.indexOf('\n') >= 0;
        if (!quote) {
            return raw;
        }
        return '"' + raw.replace("\"", "\"\"") + '"';
    }
}
