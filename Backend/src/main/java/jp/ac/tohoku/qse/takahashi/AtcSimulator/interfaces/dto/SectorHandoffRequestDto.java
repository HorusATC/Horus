package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import jakarta.validation.constraints.NotNull;

public record SectorHandoffRequestDto(
        @NotNull(message = "handedOff is required") Boolean handedOff) {}
