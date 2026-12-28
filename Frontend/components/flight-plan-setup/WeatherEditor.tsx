"use client";

import React, { useEffect, useId, useState } from "react";
import { useLocale } from "@/context/localeContext";
import type { MessageKey } from "@/utility/i18n";
import {
  DEFAULT_FPS_WEATHER_CELL_DRAFT,
  DEFAULT_FPS_WIND_LEVEL_DRAFT,
  MAX_WEATHER_CELLS,
  MAX_WIND_PROFILE_LEVELS,
  WEATHER_CELL_INTENSITIES,
  allocateWeatherRowId,
  cellsFromWeatherBlock,
  formatWeatherCellSummary,
  formatWindLevelSummary,
  mergeScenarioWeatherBlock,
  parseWeatherCellDraftFields,
  parseWindLevelDraftFields,
  sortWindLevelsAscending,
  weatherCellToDraft,
  windLevelToDraft,
  windLevelsFromWeatherBlock,
  type ScenarioWeatherBlock,
  type ScenarioWeatherCell,
  type ScenarioWindLevel,
  type WeatherCellDraftField,
  type WeatherCellDraftFields,
  type WindLevelDraftField,
  type WindLevelDraftFields,
} from "@/utility/scenario/scenarioWeatherDraft";

type CellRow = {
  id: string;
  cell: ScenarioWeatherCell;
};

type WindRow = {
  id: string;
  level: ScenarioWindLevel;
};

type CellEditorState = {
  rowId: string | null;
  draft: WeatherCellDraftFields;
  errors: Partial<Record<WeatherCellDraftField, MessageKey>>;
};

type WindEditorState = {
  rowId: string | null;
  draft: WindLevelDraftFields;
  errors: Partial<Record<WindLevelDraftField, MessageKey>>;
};

function rowsFromCells(cells: readonly ScenarioWeatherCell[]): CellRow[] {
  return cells.map((cell) => ({ id: allocateWeatherRowId(), cell }));
}

function rowsFromLevels(levels: readonly ScenarioWindLevel[]): WindRow[] {
  return levels.map((level) => ({ id: allocateWeatherRowId(), level }));
}

function optionalNumberEqual(
  left: number | null | undefined,
  right: number | null | undefined
): boolean {
  return (left ?? null) === (right ?? null);
}

function weatherCellsEqual(
  left: ScenarioWeatherCell,
  right: ScenarioWeatherCell
): boolean {
  return (
    left.latitude === right.latitude &&
    left.longitude === right.longitude &&
    left.radiusNm === right.radiusNm &&
    left.intensity === right.intensity &&
    optionalNumberEqual(left.baseAltitudeFt, right.baseAltitudeFt) &&
    optionalNumberEqual(left.topAltitudeFt, right.topAltitudeFt) &&
    optionalNumberEqual(left.driftSpeedKt, right.driftSpeedKt) &&
    optionalNumberEqual(left.driftHeadingDeg, right.driftHeadingDeg)
  );
}

function windLevelsEqual(
  left: ScenarioWindLevel,
  right: ScenarioWindLevel
): boolean {
  return (
    left.altitudeFt === right.altitudeFt &&
    left.directionDeg === right.directionDeg &&
    left.speedKt === right.speedKt
  );
}

function syncCellRows(
  previous: CellRow[],
  cells: readonly ScenarioWeatherCell[]
): CellRow[] {
  const usedIds = new Set<string>();
  return cells.map((cell) => {
    const matched = previous.find(
      (row) => !usedIds.has(row.id) && weatherCellsEqual(row.cell, cell)
    );
    if (matched !== undefined) {
      usedIds.add(matched.id);
      return { id: matched.id, cell };
    }
    return { id: allocateWeatherRowId(), cell };
  });
}

function syncWindRows(
  previous: WindRow[],
  levels: readonly ScenarioWindLevel[]
): WindRow[] {
  const usedIds = new Set<string>();
  return levels.map((level) => {
    const matched = previous.find(
      (row) => !usedIds.has(row.id) && windLevelsEqual(row.level, level)
    );
    if (matched !== undefined) {
      usedIds.add(matched.id);
      return { id: matched.id, level };
    }
    return { id: allocateWeatherRowId(), level };
  });
}

function editorForExistingRowId<T extends { rowId: string | null }>(
  editor: T | null,
  rowIds: ReadonlySet<string>
): T | null {
  if (editor === null) {
    return null;
  }
  if (editor.rowId === null) {
    return editor;
  }
  if (!rowIds.has(editor.rowId)) {
    return null;
  }
  return editor;
}

type WeatherEditorProps = {
  weather: ScenarioWeatherBlock | undefined;
  onChange: (weather: ScenarioWeatherBlock | undefined) => void;
  selectedCellIndex?: number | null;
  onSelectedCellIndexChange?: (index: number | null) => void;
};

export function WeatherEditor({
  weather,
  onChange,
  selectedCellIndex = null,
  onSelectedCellIndexChange,
}: WeatherEditorProps) {
  const { t } = useLocale();
  const baseId = useId();
  const [cellRows, setCellRows] = useState<CellRow[]>(() =>
    rowsFromCells(cellsFromWeatherBlock(weather))
  );
  const [windRows, setWindRows] = useState<WindRow[]>(() =>
    rowsFromLevels(windLevelsFromWeatherBlock(weather))
  );
  const [cellEditor, setCellEditor] = useState<CellEditorState | null>(null);
  const [windEditor, setWindEditor] = useState<WindEditorState | null>(null);

  useEffect(() => {
    const nextCells = cellsFromWeatherBlock(weather);
    const nextLevels = windLevelsFromWeatherBlock(weather);
    setCellRows((previous) => syncCellRows(previous, nextCells));
    setWindRows((previous) => syncWindRows(previous, nextLevels));
  }, [weather]);

  useEffect(() => {
    const cellIds = new Set(cellRows.map((row) => row.id));
    setCellEditor((editor) => editorForExistingRowId(editor, cellIds));
  }, [cellRows]);

  useEffect(() => {
    const windIds = new Set(windRows.map((row) => row.id));
    setWindEditor((editor) => editorForExistingRowId(editor, windIds));
  }, [windRows]);

  useEffect(() => {
    if (selectedCellIndex === null || selectedCellIndex === undefined) {
      return;
    }
    if (selectedCellIndex < 0 || selectedCellIndex >= cellRows.length) {
      onSelectedCellIndexChange?.(null);
    }
  }, [cellRows.length, selectedCellIndex, onSelectedCellIndexChange]);

  useEffect(() => {
    if (selectedCellIndex === null || selectedCellIndex === undefined) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onSelectedCellIndexChange?.(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCellIndex, onSelectedCellIndexChange]);

  const fieldClass =
    "w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]";
  const errorClass = "mt-1 text-xs text-[#b42318]";
  const buttonClass =
    "rounded-full border border-[#e4d8c4] bg-white px-3 py-1 text-xs font-semibold text-[#1c1915] hover:border-[#c2410c] disabled:opacity-40";
  const primaryButtonClass =
    "rounded-full bg-[#c2410c] px-3 py-1 text-xs font-semibold text-white hover:bg-[#9a3412] disabled:opacity-40";
  const placeActiveButtonClass =
    "rounded-full border border-[#c2410c] bg-[#c2410c] px-3 py-1 text-xs font-semibold text-white hover:bg-[#9a3412] disabled:opacity-40";

  const emitWeather = (
    cells: readonly ScenarioWeatherCell[],
    levels: readonly ScenarioWindLevel[]
  ) => {
    onChange(
      mergeScenarioWeatherBlock({
        previous: weather,
        cells,
        windProfile: levels,
      })
    );
  };

  const openNewCellEditor = () => {
    if (cellRows.length >= MAX_WEATHER_CELLS) {
      return;
    }
    setCellEditor({
      rowId: null,
      draft: { ...DEFAULT_FPS_WEATHER_CELL_DRAFT },
      errors: {},
    });
  };

  const openEditCellEditor = (row: CellRow) => {
    setCellEditor({
      rowId: row.id,
      draft: weatherCellToDraft(row.cell),
      errors: {},
    });
  };

  const commitCellEditor = () => {
    if (cellEditor === null) {
      return;
    }
    const parsed = parseWeatherCellDraftFields(cellEditor.draft);
    if (!parsed.ok) {
      setCellEditor({ ...cellEditor, errors: parsed.errors });
      return;
    }
    const nextRows =
      cellEditor.rowId === null
        ? [...cellRows, { id: allocateWeatherRowId(), cell: parsed.cell }]
        : cellRows.map((row) =>
            row.id === cellEditor.rowId
              ? { id: row.id, cell: parsed.cell }
              : row
          );
    setCellRows(nextRows);
    emitWeather(
      nextRows.map((row) => row.cell),
      windRows.map((row) => row.level)
    );
    setCellEditor(null);
  };

  const removeCell = (rowId: string) => {
    const removedIndex = cellRows.findIndex((row) => row.id === rowId);
    const nextRows = cellRows.filter((row) => row.id !== rowId);
    setCellRows(nextRows);
    emitWeather(
      nextRows.map((row) => row.cell),
      windRows.map((row) => row.level)
    );
    setCellEditor((editor) =>
      editorForExistingRowId(editor, new Set(nextRows.map((row) => row.id)))
    );
    if (
      selectedCellIndex !== null &&
      selectedCellIndex !== undefined &&
      removedIndex !== -1 &&
      selectedCellIndex === removedIndex
    ) {
      onSelectedCellIndexChange?.(null);
    } else if (
      selectedCellIndex !== null &&
      selectedCellIndex !== undefined &&
      removedIndex !== -1 &&
      selectedCellIndex > removedIndex
    ) {
      onSelectedCellIndexChange?.(selectedCellIndex - 1);
    }
  };

  const togglePlaceOnMap = (index: number) => {
    if (selectedCellIndex === index) {
      onSelectedCellIndexChange?.(null);
      return;
    }
    onSelectedCellIndexChange?.(index);
  };

  const openNewWindEditor = () => {
    if (windRows.length >= MAX_WIND_PROFILE_LEVELS) {
      return;
    }
    setWindEditor({
      rowId: null,
      draft: { ...DEFAULT_FPS_WIND_LEVEL_DRAFT },
      errors: {},
    });
  };

  const openEditWindEditor = (row: WindRow) => {
    setWindEditor({
      rowId: row.id,
      draft: windLevelToDraft(row.level),
      errors: {},
    });
  };

  const commitWindEditor = () => {
    if (windEditor === null) {
      return;
    }
    const siblingAltitudes = windRows
      .filter((row) => row.id !== windEditor.rowId)
      .map((row) => row.level.altitudeFt);
    const parsed = parseWindLevelDraftFields(
      windEditor.draft,
      siblingAltitudes
    );
    if (!parsed.ok) {
      setWindEditor({ ...windEditor, errors: parsed.errors });
      return;
    }
    const nextRows =
      windEditor.rowId === null
        ? [...windRows, { id: allocateWeatherRowId(), level: parsed.level }]
        : windRows.map((row) =>
            row.id === windEditor.rowId
              ? { id: row.id, level: parsed.level }
              : row
          );
    const sortedLevels = sortWindLevelsAscending(
      nextRows.map((row) => row.level)
    );
    const sortedRows = syncWindRows(nextRows, sortedLevels);
    setWindRows(sortedRows);
    emitWeather(
      cellRows.map((row) => row.cell),
      sortedLevels
    );
    setWindEditor(null);
  };

  const removeWind = (rowId: string) => {
    const nextRows = windRows.filter((row) => row.id !== rowId);
    setWindRows(nextRows);
    emitWeather(
      cellRows.map((row) => row.cell),
      nextRows.map((row) => row.level)
    );
    setWindEditor((editor) =>
      editorForExistingRowId(editor, new Set(nextRows.map((row) => row.id)))
    );
  };

  const renderCellFieldError = (field: WeatherCellDraftField) => {
    const key = cellEditor?.errors[field];
    if (key === undefined) {
      return null;
    }
    return (
      <p role="alert" className={errorClass}>
        {t(key)}
      </p>
    );
  };

  const renderWindFieldError = (field: WindLevelDraftField) => {
    const key = windEditor?.errors[field];
    if (key === undefined) {
      return null;
    }
    return (
      <p role="alert" className={errorClass}>
        {t(key)}
      </p>
    );
  };

  const cellDraft = cellEditor?.draft;
  const windDraft = windEditor?.draft;

  return (
    <section data-testid="fps-weather-editor" className="space-y-5">
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
        {t("fps.weather.title")}
      </h2>
      <p className="text-sm text-[#6b6256]">{t("fps.weather.helper")}</p>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
            {t("fps.weather.cells.title")}
          </h3>
          <button
            type="button"
            data-testid="fps-weather-cell-add"
            className={buttonClass}
            disabled={
              cellRows.length >= MAX_WEATHER_CELLS || cellEditor !== null
            }
            onClick={openNewCellEditor}
          >
            {t("fps.weather.cells.add")}
          </button>
        </div>
        {cellRows.length === 0 && cellEditor === null ? (
          <p className="text-sm text-[#6b6256]">
            {t("fps.weather.cells.empty")}
          </p>
        ) : (
          <ul className="space-y-2" data-testid="fps-weather-cells-list">
            {cellRows.map((row, index) => (
              <li
                key={row.id}
                data-testid={`fps-weather-cell-row-${index}`}
                className="rounded-2xl border border-[#e4d8c4] bg-white/70 px-3 py-2"
              >
                {cellEditor?.rowId === row.id && cellDraft ? (
                  <CellDraftForm
                    baseId={`${baseId}-cell-${row.id}`}
                    draft={cellDraft}
                    fieldClass={fieldClass}
                    primaryButtonClass={primaryButtonClass}
                    buttonClass={buttonClass}
                    onChangeDraft={(next) =>
                      setCellEditor({
                        rowId: row.id,
                        draft: next,
                        errors: {},
                      })
                    }
                    onCommit={commitCellEditor}
                    onCancel={() => setCellEditor(null)}
                    renderError={renderCellFieldError}
                    t={t}
                  />
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p
                      data-testid={`fps-weather-cell-summary-${index}`}
                      className="font-[family-name:var(--font-geist-mono)] text-xs text-[#1c1915]"
                    >
                      {formatWeatherCellSummary(row.cell)}
                    </p>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        data-testid={`fps-weather-cell-place-${index}`}
                        className={
                          selectedCellIndex === index
                            ? placeActiveButtonClass
                            : buttonClass
                        }
                        aria-pressed={selectedCellIndex === index}
                        disabled={cellEditor !== null}
                        onClick={() => togglePlaceOnMap(index)}
                      >
                        {t("fps.weather.cells.placeOnMap")}
                      </button>
                      <button
                        type="button"
                        data-testid={`fps-weather-cell-edit-${index}`}
                        className={buttonClass}
                        disabled={cellEditor !== null}
                        onClick={() => openEditCellEditor(row)}
                      >
                        {t("fps.weather.cells.edit")}
                      </button>
                      <button
                        type="button"
                        data-testid={`fps-weather-cell-remove-${index}`}
                        className={buttonClass}
                        onClick={() => removeCell(row.id)}
                      >
                        {t("fps.weather.cells.remove")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {cellEditor?.rowId === null && cellDraft ? (
          <div
            data-testid="fps-weather-cell-new-form"
            className="rounded-2xl border border-[#e4d8c4] bg-white px-3 py-3"
          >
            <CellDraftForm
              baseId={`${baseId}-cell-new`}
              draft={cellDraft}
              fieldClass={fieldClass}
              primaryButtonClass={primaryButtonClass}
              buttonClass={buttonClass}
              onChangeDraft={(next) =>
                setCellEditor({ rowId: null, draft: next, errors: {} })
              }
              onCommit={commitCellEditor}
              onCancel={() => setCellEditor(null)}
              renderError={renderCellFieldError}
              t={t}
            />
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
            {t("fps.weather.wind.title")}
          </h3>
          <button
            type="button"
            data-testid="fps-weather-wind-add"
            className={buttonClass}
            disabled={
              windRows.length >= MAX_WIND_PROFILE_LEVELS || windEditor !== null
            }
            onClick={openNewWindEditor}
          >
            {t("fps.weather.wind.add")}
          </button>
        </div>
        {windRows.length === 0 && windEditor === null ? (
          <p className="text-sm text-[#6b6256]">
            {t("fps.weather.wind.empty")}
          </p>
        ) : (
          <ul className="space-y-2" data-testid="fps-weather-wind-list">
            {windRows.map((row, index) => (
              <li
                key={row.id}
                data-testid={`fps-weather-wind-row-${index}`}
                className="rounded-2xl border border-[#e4d8c4] bg-white/70 px-3 py-2"
              >
                {windEditor?.rowId === row.id && windDraft ? (
                  <WindDraftForm
                    baseId={`${baseId}-wind-${row.id}`}
                    draft={windDraft}
                    fieldClass={fieldClass}
                    primaryButtonClass={primaryButtonClass}
                    buttonClass={buttonClass}
                    onChangeDraft={(next) =>
                      setWindEditor({
                        rowId: row.id,
                        draft: next,
                        errors: {},
                      })
                    }
                    onCommit={commitWindEditor}
                    onCancel={() => setWindEditor(null)}
                    renderError={renderWindFieldError}
                    t={t}
                  />
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p
                      data-testid={`fps-weather-wind-summary-${index}`}
                      className="font-[family-name:var(--font-geist-mono)] text-xs text-[#1c1915]"
                    >
                      {formatWindLevelSummary(row.level)}
                    </p>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        data-testid={`fps-weather-wind-edit-${index}`}
                        className={buttonClass}
                        disabled={windEditor !== null}
                        onClick={() => openEditWindEditor(row)}
                      >
                        {t("fps.weather.wind.edit")}
                      </button>
                      <button
                        type="button"
                        data-testid={`fps-weather-wind-remove-${index}`}
                        className={buttonClass}
                        onClick={() => removeWind(row.id)}
                      >
                        {t("fps.weather.wind.remove")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {windEditor?.rowId === null && windDraft ? (
          <div
            data-testid="fps-weather-wind-new-form"
            className="rounded-2xl border border-[#e4d8c4] bg-white px-3 py-3"
          >
            <WindDraftForm
              baseId={`${baseId}-wind-new`}
              draft={windDraft}
              fieldClass={fieldClass}
              primaryButtonClass={primaryButtonClass}
              buttonClass={buttonClass}
              onChangeDraft={(next) =>
                setWindEditor({ rowId: null, draft: next, errors: {} })
              }
              onCommit={commitWindEditor}
              onCancel={() => setWindEditor(null)}
              renderError={renderWindFieldError}
              t={t}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

type Translate = (
  key: MessageKey,
  vars?: Record<string, string | number>
) => string;

type CellDraftFormProps = {
  baseId: string;
  draft: WeatherCellDraftFields;
  fieldClass: string;
  primaryButtonClass: string;
  buttonClass: string;
  onChangeDraft: (draft: WeatherCellDraftFields) => void;
  onCommit: () => void;
  onCancel: () => void;
  renderError: (field: WeatherCellDraftField) => React.ReactNode;
  t: Translate;
};

function CellDraftForm({
  baseId,
  draft,
  fieldClass,
  primaryButtonClass,
  buttonClass,
  onChangeDraft,
  onCommit,
  onCancel,
  renderError,
  t,
}: CellDraftFormProps) {
  return (
    <div className="space-y-2">
      <label className="block text-xs text-[#6b6256]" htmlFor={`${baseId}-lat`}>
        {t("fps.weather.cells.latitude")}
        <input
          id={`${baseId}-lat`}
          data-testid="fps-weather-cell-latitude"
          type="text"
          inputMode="decimal"
          className={`${fieldClass} mt-1`}
          value={draft.latitude}
          onChange={(event) =>
            onChangeDraft({ ...draft, latitude: event.target.value })
          }
        />
        {renderError("latitude")}
      </label>
      <label className="block text-xs text-[#6b6256]" htmlFor={`${baseId}-lon`}>
        {t("fps.weather.cells.longitude")}
        <input
          id={`${baseId}-lon`}
          data-testid="fps-weather-cell-longitude"
          type="text"
          inputMode="decimal"
          className={`${fieldClass} mt-1`}
          value={draft.longitude}
          onChange={(event) =>
            onChangeDraft({ ...draft, longitude: event.target.value })
          }
        />
        {renderError("longitude")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-radius`}
      >
        {t("fps.weather.cells.radiusNm")}
        <input
          id={`${baseId}-radius`}
          data-testid="fps-weather-cell-radius"
          type="text"
          inputMode="decimal"
          className={`${fieldClass} mt-1`}
          value={draft.radiusNm}
          onChange={(event) =>
            onChangeDraft({ ...draft, radiusNm: event.target.value })
          }
        />
        {renderError("radiusNm")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-intensity`}
      >
        {t("fps.weather.cells.intensity")}
        <select
          id={`${baseId}-intensity`}
          data-testid="fps-weather-cell-intensity"
          className={`${fieldClass} mt-1`}
          value={draft.intensity}
          onChange={(event) =>
            onChangeDraft({ ...draft, intensity: event.target.value })
          }
        >
          {WEATHER_CELL_INTENSITIES.map((intensity) => (
            <option key={intensity} value={intensity}>
              {intensity}
            </option>
          ))}
        </select>
        {renderError("intensity")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-base`}
      >
        {t("fps.weather.cells.baseAltitudeFt")}
        <input
          id={`${baseId}-base`}
          data-testid="fps-weather-cell-base"
          type="text"
          inputMode="numeric"
          className={`${fieldClass} mt-1`}
          value={draft.baseAltitudeFt}
          onChange={(event) =>
            onChangeDraft({ ...draft, baseAltitudeFt: event.target.value })
          }
        />
        {renderError("baseAltitudeFt")}
      </label>
      <label className="block text-xs text-[#6b6256]" htmlFor={`${baseId}-top`}>
        {t("fps.weather.cells.topAltitudeFt")}
        <input
          id={`${baseId}-top`}
          data-testid="fps-weather-cell-top"
          type="text"
          inputMode="numeric"
          className={`${fieldClass} mt-1`}
          value={draft.topAltitudeFt}
          onChange={(event) =>
            onChangeDraft({ ...draft, topAltitudeFt: event.target.value })
          }
        />
        {renderError("topAltitudeFt")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-drift-speed`}
      >
        {t("fps.weather.cells.driftSpeedKt")}
        <input
          id={`${baseId}-drift-speed`}
          data-testid="fps-weather-cell-drift-speed"
          type="text"
          inputMode="decimal"
          className={`${fieldClass} mt-1`}
          value={draft.driftSpeedKt}
          onChange={(event) =>
            onChangeDraft({ ...draft, driftSpeedKt: event.target.value })
          }
        />
        {renderError("driftSpeedKt")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-drift-heading`}
      >
        {t("fps.weather.cells.driftHeadingDeg")}
        <input
          id={`${baseId}-drift-heading`}
          data-testid="fps-weather-cell-drift-heading"
          type="text"
          inputMode="decimal"
          className={`${fieldClass} mt-1`}
          value={draft.driftHeadingDeg}
          onChange={(event) =>
            onChangeDraft({ ...draft, driftHeadingDeg: event.target.value })
          }
        />
        {renderError("driftHeadingDeg")}
      </label>
      {renderError("form")}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          data-testid="fps-weather-cell-save"
          className={primaryButtonClass}
          onClick={onCommit}
        >
          {t("fps.weather.cells.save")}
        </button>
        <button
          type="button"
          data-testid="fps-weather-cell-cancel"
          className={buttonClass}
          onClick={onCancel}
        >
          {t("fps.weather.cells.cancel")}
        </button>
      </div>
    </div>
  );
}

type WindDraftFormProps = {
  baseId: string;
  draft: WindLevelDraftFields;
  fieldClass: string;
  primaryButtonClass: string;
  buttonClass: string;
  onChangeDraft: (draft: WindLevelDraftFields) => void;
  onCommit: () => void;
  onCancel: () => void;
  renderError: (field: WindLevelDraftField) => React.ReactNode;
  t: Translate;
};

function WindDraftForm({
  baseId,
  draft,
  fieldClass,
  primaryButtonClass,
  buttonClass,
  onChangeDraft,
  onCommit,
  onCancel,
  renderError,
  t,
}: WindDraftFormProps) {
  return (
    <div className="space-y-2">
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-altitude`}
      >
        {t("fps.weather.wind.altitudeFt")}
        <input
          id={`${baseId}-altitude`}
          data-testid="fps-weather-wind-altitude"
          type="text"
          inputMode="numeric"
          className={`${fieldClass} mt-1`}
          value={draft.altitudeFt}
          onChange={(event) =>
            onChangeDraft({ ...draft, altitudeFt: event.target.value })
          }
        />
        {renderError("altitudeFt")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-direction`}
      >
        {t("fps.weather.wind.directionDeg")}
        <input
          id={`${baseId}-direction`}
          data-testid="fps-weather-wind-direction"
          type="text"
          inputMode="numeric"
          className={`${fieldClass} mt-1`}
          value={draft.directionDeg}
          onChange={(event) =>
            onChangeDraft({ ...draft, directionDeg: event.target.value })
          }
        />
        {renderError("directionDeg")}
      </label>
      <label
        className="block text-xs text-[#6b6256]"
        htmlFor={`${baseId}-speed`}
      >
        {t("fps.weather.wind.speedKt")}
        <input
          id={`${baseId}-speed`}
          data-testid="fps-weather-wind-speed"
          type="text"
          inputMode="numeric"
          className={`${fieldClass} mt-1`}
          value={draft.speedKt}
          onChange={(event) =>
            onChangeDraft({ ...draft, speedKt: event.target.value })
          }
        />
        {renderError("speedKt")}
      </label>
      {renderError("form")}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          data-testid="fps-weather-wind-save"
          className={primaryButtonClass}
          onClick={onCommit}
        >
          {t("fps.weather.wind.save")}
        </button>
        <button
          type="button"
          data-testid="fps-weather-wind-cancel"
          className={buttonClass}
          onClick={onCancel}
        >
          {t("fps.weather.wind.cancel")}
        </button>
      </div>
    </div>
  );
}
