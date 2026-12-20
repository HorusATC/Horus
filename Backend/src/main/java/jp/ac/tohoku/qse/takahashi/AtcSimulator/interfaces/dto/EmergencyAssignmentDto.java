package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import jakarta.validation.constraints.NotNull;

public record EmergencyAssignmentDto(
        @NotNull(message = "emergency is required") String emergency) {}
