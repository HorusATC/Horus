package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTickScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SimulationSpeedErrorResponse;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SimulationSpeedRequest;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SimulationSpeedResponse;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SimulationStatusDto;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/simulation")
@Validated
public class SimulationController {

    private static final Logger logger = LoggerFactory.getLogger(SimulationController.class);

    private final SimulationState simulationState;
    private final SimulationTiming simulationTiming;
    private final SimulationTickScheduler simulationTickScheduler;

    public SimulationController(
            SimulationState simulationState,
            SimulationTiming simulationTiming,
            SimulationTickScheduler simulationTickScheduler) {
        this.simulationState = simulationState;
        this.simulationTiming = simulationTiming;
        this.simulationTickScheduler = simulationTickScheduler;
    }

    @PostMapping("/start")
    public ResponseEntity<Void> start() {
        simulationState.start();
        logger.info("Simulation started");
        return ResponseEntity.ok().build();
    }

    @PostMapping("/pause")
    public ResponseEntity<Void> pause() {
        simulationState.pause();
        logger.info("Simulation paused");
        return ResponseEntity.ok().build();
    }

    @GetMapping("/status")
    public ResponseEntity<SimulationStatusDto> getStatus() {
        return ResponseEntity.ok(new SimulationStatusDto(
                simulationState.isRunning(),
                simulationTiming.getSpeedMultiplier(),
                simulationTiming.getTickIntervalWallMs()));
    }

    @GetMapping("/speed")
    public ResponseEntity<SimulationSpeedResponse> getSpeed() {
        return ResponseEntity.ok(new SimulationSpeedResponse(
                simulationTiming.getSpeedMultiplier(),
                simulationTiming.getTickIntervalWallMs()));
    }

    @PutMapping("/speed")
    public ResponseEntity<?> putSpeed(@Valid @RequestBody SimulationSpeedRequest request) {
        double multiplier = request.speedMultiplier();
        if (!SimulationTiming.isValidPreset(multiplier)) {
            return ResponseEntity.badRequest()
                    .body(new SimulationSpeedErrorResponse(
                            "speedMultiplier must be one of: 0.25, 0.5, 1, 2, 4, 10"));
        }
        simulationTiming.setSpeedMultiplier(multiplier);
        simulationTickScheduler.reschedule();
        logger.info("Simulation speed set to {}x (tick every {} ms wall)",
                multiplier, simulationTiming.getTickIntervalWallMs());
        return ResponseEntity.ok().build();
    }
}
