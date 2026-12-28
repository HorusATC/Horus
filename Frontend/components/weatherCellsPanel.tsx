"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  WEATHER_INTENSITIES,
  englishWeatherActionMessage,
  fetchWeather,
  updateWeather,
  weatherCellsLoadErrorMessage,
  type WeatherCell,
} from "@/utility/api/weather";
import { downloadBlob } from "@/utility/browser/downloadBlob";
import {
  DEFAULT_WEATHER_CELL_DRAFT,
  MAX_WEATHER_CELLS,
  canAddWeatherCell,
  formatWeatherCellListLine,
  parseWeatherCellDraft,
  weatherCellDraftFromCell,
  type WeatherCellDraftFields,
} from "@/utility/weather/weatherCellDraft";
import {
  initialWeatherPanelAlive,
  initialWeatherRequestInFlight,
  initialWeatherRequestUnlocked,
  nextWeatherListGeneration,
  canStartWeatherCellEdit,
  planWeatherCellAdd,
  planWeatherCellEdit,
  planWeatherCellRemove,
  reconcileWeatherEditingIndex,
  runWeatherMountLoad,
  runWeatherMutationCompletion,
  shouldApplyWeatherPollResult,
  shouldCommitWeatherMutationResult,
  tryAcquireWeatherRequestLock,
  weatherEditKeepsFreshCoordinate,
} from "@/utility/weather/weatherCellMutation";
import {
  serializeLiveWeatherForDownload,
  weatherDownloadFilename,
  weatherDownloadJsonText,
} from "@/utility/weather/weatherDownload";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

const CELL_NO_LONGER_EXISTS = "Cell no longer exists";

type DraftFieldChange = (
  field: keyof WeatherCellDraftFields,
  value: string
) => void;

const WeatherCellDraftInputs: React.FC<{
  draft: WeatherCellDraftFields;
  testIdPrefix: string;
  onFieldChange: DraftFieldChange;
}> = ({ draft, testIdPrefix, onFieldChange }) => {
  const inputClassName =
    "mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent";
  const labelClassName =
    "block text-[10px] font-mono text-atc-text-muted tracking-wider";
  return (
    <div className="flex flex-col space-y-2">
      <label className={labelClassName}>
        LATITUDE
        <input
          type="text"
          inputMode="decimal"
          data-testid={`${testIdPrefix}-latitude-input`}
          value={draft.latitude}
          onChange={(event) => {
            onFieldChange("latitude", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        LONGITUDE
        <input
          type="text"
          inputMode="decimal"
          data-testid={`${testIdPrefix}-longitude-input`}
          value={draft.longitude}
          onChange={(event) => {
            onFieldChange("longitude", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        RADIUS (NM)
        <input
          type="text"
          inputMode="decimal"
          data-testid={`${testIdPrefix}-radius-input`}
          value={draft.radiusNm}
          onChange={(event) => {
            onFieldChange("radiusNm", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        INTENSITY
        <select
          data-testid={`${testIdPrefix}-intensity-select`}
          className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text focus:outline-none focus:border-atc-accent"
          value={draft.intensity}
          onChange={(event) => {
            onFieldChange("intensity", event.target.value);
          }}
        >
          {WEATHER_INTENSITIES.map((intensity) => (
            <option key={intensity} value={intensity}>
              {intensity}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClassName}>
        BASE ALT (FT)
        <input
          type="text"
          inputMode="numeric"
          data-testid={`${testIdPrefix}-base-altitude-input`}
          value={draft.baseAltitudeFt}
          onChange={(event) => {
            onFieldChange("baseAltitudeFt", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        TOP ALT (FT)
        <input
          type="text"
          inputMode="numeric"
          data-testid={`${testIdPrefix}-top-altitude-input`}
          value={draft.topAltitudeFt}
          onChange={(event) => {
            onFieldChange("topAltitudeFt", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        DRIFT SPEED (KT)
        <input
          type="text"
          inputMode="decimal"
          data-testid={`${testIdPrefix}-drift-speed-input`}
          value={draft.driftSpeedKt}
          onChange={(event) => {
            onFieldChange("driftSpeedKt", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        DRIFT HDG (DEG)
        <input
          type="text"
          inputMode="decimal"
          data-testid={`${testIdPrefix}-drift-heading-input`}
          value={draft.driftHeadingDeg}
          onChange={(event) => {
            onFieldChange("driftHeadingDeg", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
    </div>
  );
};

const WeatherCellsPanel: React.FC = () => {
  const [cells, setCells] = useState<WeatherCell[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [requestInFlight, setRequestInFlight] = useState(
    initialWeatherRequestInFlight()
  );
  const [downloadInFlight, setDownloadInFlight] = useState(false);
  const downloadLockRef = useRef(false);
  const [draft, setDraft] = useState<WeatherCellDraftFields>(
    DEFAULT_WEATHER_CELL_DRAFT
  );
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<WeatherCellDraftFields>(
    DEFAULT_WEATHER_CELL_DRAFT
  );
  const [editCoordinateBaseline, setEditCoordinateBaseline] = useState<{
    latitude: string;
    longitude: string;
  } | null>(null);
  const aliveRef = useRef(initialWeatherPanelAlive());
  const requestLockRef = useRef(initialWeatherRequestUnlocked());
  const listGenerationRef = useRef(0);
  const pollInFlightRef = useRef(initialWeatherRequestUnlocked());
  const editingIndexRef = useRef<number | null>(null);

  const bumpListGeneration = () => {
    listGenerationRef.current = nextWeatherListGeneration(
      listGenerationRef.current
    );
  };

  const closeEditor = () => {
    editingIndexRef.current = null;
    setEditingIndex(null);
    setEditError(null);
    setEditCoordinateBaseline(null);
  };

  const applyWeatherCells = (
    next: WeatherCell[],
    options?: { removedIndex?: number }
  ) => {
    bumpListGeneration();
    setCells(next);
    setLoadError(null);
    const nextEditingIndex = reconcileWeatherEditingIndex(
      editingIndexRef.current as number,
      next.length,
      options?.removedIndex !== undefined
        ? { removedIndex: options.removedIndex }
        : undefined
    );
    if (typeof nextEditingIndex === "number") {
      editingIndexRef.current = nextEditingIndex;
      setEditingIndex(nextEditingIndex);
      return;
    }
    closeEditor();
  };

  const applyWeatherCellsRef = useRef(applyWeatherCells);
  applyWeatherCellsRef.current = applyWeatherCells;

  const beginRequest = (): boolean => {
    if (!tryAcquireWeatherRequestLock(requestLockRef)) {
      return tryAcquireWeatherRequestLock(requestLockRef);
    }
    bumpListGeneration();
    setRequestInFlight(initialWeatherRequestInFlight());
    return true;
  };

  const endRequest = () => {
    requestLockRef.current = initialWeatherRequestUnlocked();
    setRequestInFlight(initialWeatherRequestUnlocked());
  };

  useEffect(() => {
    aliveRef.current = initialWeatherPanelAlive();
    const abortController = new AbortController();
    requestLockRef.current = initialWeatherRequestInFlight();
    setRequestInFlight(initialWeatherRequestInFlight());
    const loadOnMount = async () => {
      const result = await fetchWeather(abortController.signal);
      runWeatherMountLoad(
        {
          alive: aliveRef.current,
          aborted: abortController.signal.aborted,
        },
        result,
        {
          onSuccess: (nextCells) => {
            applyWeatherCellsRef.current(nextCells);
          },
          onError: (message) => {
            setLoadError(weatherCellsLoadErrorMessage(message));
          },
          onSettled: () => {
            requestLockRef.current = initialWeatherRequestUnlocked();
            setRequestInFlight(initialWeatherRequestUnlocked());
          },
        }
      );
    };
    void loadOnMount();

    const pollAbortController = new AbortController();
    const pollIntervalId = setInterval(() => {
      if (
        requestLockRef.current ||
        pollInFlightRef.current ||
        pollAbortController.signal.aborted
      ) {
        return;
      }
      pollInFlightRef.current = true;
      const startedGeneration = listGenerationRef.current;
      void fetchWeather(pollAbortController.signal)
        .then((result) => {
          if (
            !shouldApplyWeatherPollResult({
              alive: aliveRef.current,
              aborted: pollAbortController.signal.aborted,
              locked: requestLockRef.current,
              startedGeneration,
              currentGeneration: listGenerationRef.current,
            })
          ) {
            return;
          }
          if (result.ok) {
            applyWeatherCellsRef.current(result.data.cells);
          }
        })
        .finally(() => {
          pollInFlightRef.current = initialWeatherRequestUnlocked();
        });
    }, GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);

    return () => {
      aliveRef.current = false;
      requestLockRef.current = initialWeatherRequestUnlocked();
      abortController.abort();
      clearInterval(pollIntervalId);
      pollAbortController.abort();
    };
  }, []);
  const putWeatherCells = async (nextCells: WeatherCell[]) => {
    const result = await updateWeather(nextCells);
    runWeatherMutationCompletion(aliveRef.current, result, {
      onSettled: endRequest,
      onSuccess: applyWeatherCells,
      onError: (message) => {
        setActionError(englishWeatherActionMessage(message, 400));
      },
    });
  };

  const mutateCells = async (nextCells: WeatherCell[]) => {
    if (!beginRequest()) return;
    setActionError(null);
    setDraftError(null);
    await putWeatherCells(nextCells);
  };

  const onRefresh = async () => {
    if (!beginRequest()) return;
    setActionError(null);
    setDraftError(null);
    const result = await fetchWeather();
    runWeatherMutationCompletion(aliveRef.current, result, {
      onSettled: endRequest,
      onSuccess: applyWeatherCells,
      onError: (message) => {
        setLoadError(weatherCellsLoadErrorMessage(message));
      },
    });
  };

  const onDownloadWeather = async () => {
    if (downloadLockRef.current || requestLockRef.current) {
      return;
    }
    downloadLockRef.current = true;
    setDownloadInFlight(true);
    setActionError(null);
    const result = await fetchWeather();
    if (!aliveRef.current) {
      downloadLockRef.current = false;
      setDownloadInFlight(false);
      return;
    }
    if (!result.ok) {
      downloadLockRef.current = false;
      setDownloadInFlight(false);
      setActionError(weatherCellsLoadErrorMessage(result.message));
      return;
    }
    const document = serializeLiveWeatherForDownload({
      cells: result.data.cells,
      windProfile: result.data.windProfile,
    });
    downloadBlob(
      new Blob([weatherDownloadJsonText(document)], {
        type: "application/json",
      }),
      weatherDownloadFilename()
    );
    downloadLockRef.current = false;
    setDownloadInFlight(false);
  };

  const onClearAll = () => {
    if (requestLockRef.current || cells.length === 0) {
      return;
    }
    closeEditor();
    void mutateCells([]);
  };

  const onRemove = async (index: number) => {
    if (!beginRequest()) return;
    setActionError(null);
    setDraftError(null);
    const fresh = await fetchWeather();
    if (!shouldCommitWeatherMutationResult(aliveRef.current)) {
      return;
    }
    if (!fresh.ok) {
      endRequest();
      if (fresh.kind === "aborted") {
        return;
      }
      setActionError(weatherCellsLoadErrorMessage(fresh.message));
      return;
    }
    const plan = planWeatherCellRemove(fresh.data.cells, index);
    if (plan.kind === "index-out-of-range") {
      applyWeatherCells(plan.cells);
      endRequest();
      return;
    }
    const result = await updateWeather(plan.cells);
    runWeatherMutationCompletion(aliveRef.current, result, {
      onSettled: endRequest,
      onSuccess: (nextCells) => {
        applyWeatherCells(nextCells, { removedIndex: index });
      },
      onError: (message) => {
        setActionError(englishWeatherActionMessage(message, 400));
      },
    });
  };

  const onAddCell = async () => {
    const parsed = parseWeatherCellDraft(draft);
    if (!parsed.ok) {
      setDraftError(parsed.message);
      return;
    }
    if (!beginRequest()) return;
    setActionError(null);
    setDraftError(null);
    const fresh = await fetchWeather();
    if (!shouldCommitWeatherMutationResult(aliveRef.current)) {
      return;
    }
    if (!fresh.ok) {
      endRequest();
      if (fresh.kind === "aborted") {
        return;
      }
      setActionError(weatherCellsLoadErrorMessage(fresh.message));
      return;
    }
    const plan = planWeatherCellAdd(fresh.data.cells, parsed.cell);
    if (plan.kind === "at-cap") {
      applyWeatherCells(plan.cells);
      endRequest();
      return;
    }
    await putWeatherCells(plan.cells);
  };

  const onStartEdit = (index: number) => {
    if (!canStartWeatherCellEdit(requestLockRef.current, editingIndex)) {
      return;
    }
    const prefilled = weatherCellDraftFromCell(cells[index]!);
    editingIndexRef.current = index;
    setEditingIndex(index);
    setEditDraft(prefilled);
    setEditCoordinateBaseline({
      latitude: prefilled.latitude,
      longitude: prefilled.longitude,
    });
    setEditError(null);
  };

  const onCancelEdit = () => {
    closeEditor();
  };

  const onSaveEdit = async (
    index: number,
    baseline: { latitude: string; longitude: string }
  ) => {
    const parsed = parseWeatherCellDraft(editDraft);
    if (!parsed.ok) {
      setEditError(parsed.message);
      return;
    }
    if (!beginRequest()) return;
    setActionError(null);
    setEditError(null);
    const keepFreshLatitude = weatherEditKeepsFreshCoordinate(
      baseline.latitude,
      editDraft.latitude
    );
    const keepFreshLongitude = weatherEditKeepsFreshCoordinate(
      baseline.longitude,
      editDraft.longitude
    );
    const fresh = await fetchWeather();
    if (!shouldCommitWeatherMutationResult(aliveRef.current)) {
      return;
    }
    if (!fresh.ok) {
      endRequest();
      if (fresh.kind === "aborted") {
        return;
      }
      setActionError(weatherCellsLoadErrorMessage(fresh.message));
      return;
    }
    const plan = planWeatherCellEdit(
      fresh.data.cells,
      index,
      parsed.cell,
      keepFreshLatitude,
      keepFreshLongitude
    );
    if (plan.kind === "index-out-of-range") {
      applyWeatherCells(plan.cells);
      setActionError(CELL_NO_LONGER_EXISTS);
      endRequest();
      return;
    }
    const result = await updateWeather(plan.cells);
    runWeatherMutationCompletion(aliveRef.current, result, {
      onSettled: endRequest,
      onSuccess: (nextCells) => {
        applyWeatherCells(nextCells);
        closeEditor();
      },
      onError: (message) => {
        setActionError(englishWeatherActionMessage(message, 400));
      },
    });
  };

  const onAddDraftFieldChange: DraftFieldChange = (field, value) => {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
    setDraftError(null);
  };

  const onEditDraftFieldChange: DraftFieldChange = (field, value) => {
    setEditDraft((current) => ({
      ...current,
      [field]: value,
    }));
    setEditError(null);
  };

  const atCellCap = !canAddWeatherCell(cells.length);
  const mutationsDisabled = requestInFlight;
  const downloadDisabled = downloadInFlight || requestInFlight;
  const clearDisabled = mutationsDisabled || cells.length === 0;
  const editOpen = editCoordinateBaseline !== null;

  return (
    <div
      data-testid="weather-cells-panel"
      className="bg-atc-surface border border-atc-border rounded-lg p-3 w-full max-w-80"
    >
      <div
        data-testid="weather-cells-panel-header"
        className="flex flex-wrap items-center justify-between gap-1.5 mb-2"
      >
        <h3 className="text-xs font-bold text-atc-text font-mono tracking-wider whitespace-nowrap">
          {`WEATHER CELLS (${cells.length})`}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="weather-cells-refresh-button"
            disabled={requestInFlight}
            onClick={() => {
              void onRefresh();
            }}
            className="whitespace-nowrap px-2 py-1 text-[10px] font-mono tracking-wider font-bold
                       bg-atc-surface-elevated border border-atc-border rounded text-atc-text
                       hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                       focus:ring-offset-1 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            REFRESH
          </button>
          <button
            type="button"
            data-testid="weather-cells-download-button"
            disabled={downloadDisabled}
            onClick={() => {
              void onDownloadWeather();
            }}
            className="whitespace-nowrap px-2 py-1 text-[10px] font-mono tracking-wider font-bold
                       bg-atc-surface-elevated border border-atc-border rounded text-atc-text
                       hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                       focus:ring-offset-1 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            DOWNLOAD WEATHER
          </button>
          <button
            type="button"
            data-testid="weather-cells-clear-all-button"
            disabled={clearDisabled}
            onClick={onClearAll}
            className="whitespace-nowrap px-2 py-1 text-[10px] font-mono tracking-wider font-bold
                       bg-atc-warning text-white rounded border border-transparent
                       hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-atc-warning
                       focus:ring-offset-1 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            CLEAR ALL
          </button>
        </div>
      </div>

      {loadError !== null ? (
        <p
          role="alert"
          data-testid="weather-cells-load-error"
          className="mb-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {loadError}
        </p>
      ) : null}

      {cells.length === 0 ? (
        <p
          data-testid="weather-cells-empty"
          className="mb-3 text-[10px] font-mono text-atc-text-muted text-center"
        >
          NO ACTIVE CELLS
        </p>
      ) : (
        <ol
          data-testid="weather-cells-list"
          className="flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90 mb-3"
        >
          {cells.map((cell, index) => (
            <li
              key={`weather-cells-row-${index}`}
              data-testid={`weather-cells-row-${index}`}
              className="border-t border-atc-border/60 pt-2 first:border-t-0 first:pt-0"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  data-testid={`weather-cells-row-label-${index}`}
                  className="break-words"
                >
                  {formatWeatherCellListLine(index, cell)}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid={`weather-cells-edit-button-${index}`}
                    disabled={
                      mutationsDisabled || (editOpen && editingIndex !== index)
                    }
                    onClick={() => {
                      onStartEdit(index);
                    }}
                    className="shrink-0 px-2 py-0.5 text-[10px] font-mono tracking-wider font-bold
                               bg-atc-surface-elevated border border-atc-border rounded text-atc-text
                               hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                               focus:ring-offset-1 focus:ring-offset-atc-bg
                               disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    EDIT
                  </button>
                  <button
                    type="button"
                    data-testid={`weather-cells-remove-button-${index}`}
                    disabled={mutationsDisabled}
                    onClick={() => {
                      void onRemove(index);
                    }}
                    className="shrink-0 px-2 py-0.5 text-[10px] font-mono tracking-wider font-bold
                               bg-atc-surface-elevated border border-atc-border rounded text-atc-text
                               hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                               focus:ring-offset-1 focus:ring-offset-atc-bg
                               disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    REMOVE
                  </button>
                </div>
              </div>
              {editingIndex === index ? (
                <div
                  data-testid={`weather-cells-edit-form-${index}`}
                  className="mt-2 flex flex-col space-y-2"
                >
                  <WeatherCellDraftInputs
                    draft={editDraft}
                    testIdPrefix="weather-cells-edit"
                    onFieldChange={onEditDraftFieldChange}
                  />
                  {editError !== null ? (
                    <p
                      role="alert"
                      data-testid="weather-cells-edit-error"
                      className="text-[10px] font-mono text-atc-danger text-center"
                    >
                      {editError}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="weather-cells-edit-save-button"
                      disabled={mutationsDisabled}
                      onClick={() => {
                        void onSaveEdit(index, editCoordinateBaseline!);
                      }}
                      className="flex-1 px-2 py-1 text-[10px] font-mono tracking-wider font-bold
                                 bg-atc-accent text-white rounded border border-transparent
                                 hover:bg-atc-accent-hover focus:outline-none focus:ring-2 focus:ring-atc-accent
                                 focus:ring-offset-1 focus:ring-offset-atc-bg
                                 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      SAVE
                    </button>
                    <button
                      type="button"
                      data-testid="weather-cells-edit-cancel-button"
                      disabled={mutationsDisabled}
                      onClick={onCancelEdit}
                      className="flex-1 px-2 py-1 text-[10px] font-mono tracking-wider font-bold
                                 bg-atc-surface-elevated border border-atc-border rounded text-atc-text
                                 hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                                 focus:ring-offset-1 focus:ring-offset-atc-bg
                                 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      CANCEL
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      <div className="mb-3">
        <WeatherCellDraftInputs
          draft={draft}
          testIdPrefix="weather-cells"
          onFieldChange={onAddDraftFieldChange}
        />
      </div>

      {atCellCap ? (
        <p
          data-testid="weather-cells-cap-notice"
          className="mb-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {`Maximum ${MAX_WEATHER_CELLS} weather cells`}
        </p>
      ) : null}

      {draftError !== null ? (
        <p
          role="alert"
          data-testid="weather-cells-draft-error"
          className="mb-2 text-[10px] font-mono text-atc-danger text-center"
        >
          {draftError}
        </p>
      ) : null}

      <button
        type="button"
        data-testid="weather-cells-add-button"
        disabled={mutationsDisabled || atCellCap}
        onClick={() => {
          void onAddCell();
        }}
        className="w-full px-3 py-2 bg-atc-accent text-white font-bold text-xs
                   rounded border border-transparent font-mono tracking-wider
                   transition-colors duration-200
                   hover:bg-atc-accent-hover
                   focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        ADD CELL
      </button>

      {actionError !== null ? (
        <p
          role="alert"
          data-testid="weather-cells-action-error"
          className="mt-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {actionError}
        </p>
      ) : null}
    </div>
  );
};

export default WeatherCellsPanel;
