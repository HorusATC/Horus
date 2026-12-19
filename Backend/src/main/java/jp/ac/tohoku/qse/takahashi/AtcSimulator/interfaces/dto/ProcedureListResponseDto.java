package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/** OpenAPI-only shape of the GET /api/procedures body built by ProcedureController. */
public record ProcedureListResponseDto(@Schema(requiredMode = Schema.RequiredMode.REQUIRED) String sourceNotice, @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<ProcedureSummaryDto> procedures) {}
