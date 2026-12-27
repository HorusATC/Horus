package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStartRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStatusDto;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/scenario/auto-spawn")
public class AutoSpawnController {

    private final AutoSpawnScheduler autoSpawnScheduler;
    private final SessionRecorder sessionRecorder;
    private final AutoSpawnRequestSupport autoSpawnRequestSupport;

    public AutoSpawnController(
            AutoSpawnScheduler autoSpawnScheduler,
            SessionRecorder sessionRecorder,
            AutoSpawnRequestSupport autoSpawnRequestSupport) {
        this.autoSpawnScheduler = autoSpawnScheduler;
        this.sessionRecorder = sessionRecorder;
        this.autoSpawnRequestSupport = autoSpawnRequestSupport;
    }

    @GetMapping(produces = "application/json")
    public AutoSpawnStatusDto status() {
        long simTimeSeconds = sessionRecorder.currentSimTimeSeconds();
        AutoSpawnScheduler.StatusSnapshot snap = autoSpawnScheduler.snapshot();
        return new AutoSpawnStatusDto(
                snap.enabled(),
                snap.intervalSeconds(),
                snap.maxAircraft(),
                snap.templateCount(),
                snap.spawnedCount(),
                snap.skippedCount(),
                snap.nextSpawnSimTimeSeconds(),
                simTimeSeconds,
                snap.seed(),
                snap.templateWeights());
    }

    @PostMapping(path = "/start", consumes = "application/json", produces = "application/json")
    public ResponseEntity<?> start(@Valid @RequestBody AutoSpawnStartRequestDto request) {
        AutoSpawnRequestSupport.PrepareOutcome outcome = autoSpawnRequestSupport.prepare(request);
        if (outcome.failed()) {
            ResponseEntity<Map<String, Object>> error = outcome.error();
            if (error.getBody() == null) {
                return ResponseEntity.status(error.getStatusCode()).build();
            }
            return error;
        }
        autoSpawnScheduler.start(
                request.intervalSeconds(),
                request.maxAircraft(),
                outcome.slots(),
                request.seed(),
                request.templateWeights(),
                sessionRecorder::currentSimTimeSeconds);
        return ResponseEntity.ok(status());
    }

    @PostMapping(path = "/stop", produces = "application/json")
    public AutoSpawnStatusDto stop() {
        autoSpawnScheduler.stop();
        return status();
    }
}
