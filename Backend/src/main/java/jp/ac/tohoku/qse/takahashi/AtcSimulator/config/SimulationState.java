package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import org.springframework.stereotype.Component;

@Component
public class SimulationState {

    private boolean running = false;

    public boolean isRunning() {
        return running;
    }

    public void start() {
        running = true;
    }

    public void pause() {
        running = false;
    }
}
