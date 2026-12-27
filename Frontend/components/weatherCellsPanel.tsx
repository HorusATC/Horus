"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  WEATHER_INTENSITIES,
  englishWeatherActionMessage,
  fetchWeather,
  updateWeather,
  weatherCellsLoadErrorMessage,
  type WeatherCell,
  type WeatherIntensity,
} from "@/utility/api/weather";
import {
  DEFAULT_WEATHER_CELL_DRAFT,
  MAX_WEATHER_CELLS,
  canAddWeatherCell,
  formatWeatherCellListLine,
  parseWeatherCellDraft,
  type WeatherCellDraftFields,
} from "@/utility/weather/weatherCellDraft";
import {
  initialWeatherPanelAlive,
  initialWeatherRequestInFlight,
  initialWeatherRequestUnlocked,
  nextWeatherListGeneration,
  planWeatherCellAdd,
  planWeatherCellRemove,
  runWeatherMountLoad,
  runWeatherMutationCompletion,
  shouldApplyWeatherPollResult,
  shouldCommitWeatherMutationResult,
  tryAcquireWeatherRequestLock,
} from "@/utility/weather/weatherCellMutation";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

const WeatherCellsPanel: React.FC = () => {
  const [cells, setCells] = useState<WeatherCell[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [requestInFlight, setRequestInFlight] = useState(
    initialWeatherRequestInFlight()
  );
  const [draft, setDraft] = useState<WeatherCellDraftFields>(
    DEFAULT_WEATHER_CELL_DRAFT
  );
  const aliveRef = useRef(initialWeatherPanelAlive());
  const requestLockRef = useRef(initialWeatherRequestUnlocked());
  const listGenerationRef = useRef(0);
  const pollInFlightRef = useRef(initialWeatherRequestUnlocked());

  const bumpListGeneration = () => {
    listGenerationRef.current = nextWeatherListGeneration(
      listGenerationRef.current
    );
  };

  const applyWeatherCells = (next: WeatherCell[]) => {
    bumpListGeneration();
    setCells(next);
    setLoadError(null);
    setActionError(null);
  };

  const beginRequest = (): boolean => {
    const acquired = tryAcquireWeatherRequestLock(requestLockRef);
    if (acquired) {
      bumpListGeneration();
      setRequestInFlight(true);
    }
    return acquired;
  };

  const endRequest = () => {
    requestLockRef.current = initialWeatherRequestUnlocked();
    if (shouldCommitWeatherMutationResult(aliveRef.current)) {
      setRequestInFlight(initialWeatherRequestUnlocked());
    }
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
            listGenerationRef.current = nextWeatherListGeneration(
              listGenerationRef.current
            );
            setCells(nextCells);
            setLoadError(null);
            setActionError(null);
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
            listGenerationRef.current = nextWeatherListGeneration(
              listGenerationRef.current
            );
            setCells(result.data.cells);
            setLoadError(null);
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

  const onClearAll = () => {
    if (requestLockRef.current || cells.length === 0) {
      return;
    }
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
    await putWeatherCells(plan.cells);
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

  const atCellCap = !canAddWeatherCell(cells.length);
  const mutationsDisabled = requestInFlight;
  const clearDisabled = mutationsDisabled || cells.length === 0;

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
              key={`${cell.latitude},${cell.longitude},${cell.radiusNm},${cell.intensity},${index}`}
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
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-col space-y-2 mb-3">
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          LATITUDE
          <input
            type="text"
            inputMode="decimal"
            data-testid="weather-cells-latitude-input"
            value={draft.latitude}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                latitude: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          LONGITUDE
          <input
            type="text"
            inputMode="decimal"
            data-testid="weather-cells-longitude-input"
            value={draft.longitude}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                longitude: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          RADIUS (NM)
          <input
            type="text"
            inputMode="decimal"
            data-testid="weather-cells-radius-input"
            value={draft.radiusNm}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                radiusNm: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          INTENSITY
          <select
            data-testid="weather-cells-intensity-select"
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text focus:outline-none focus:border-atc-accent"
            value={draft.intensity}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                intensity: event.target.value as WeatherIntensity,
              }));
              setDraftError(null);
            }}
          >
            {WEATHER_INTENSITIES.map((intensity) => (
              <option key={intensity} value={intensity}>
                {intensity}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          BASE ALT (FT)
          <input
            type="text"
            inputMode="numeric"
            data-testid="weather-cells-base-altitude-input"
            value={draft.baseAltitudeFt}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                baseAltitudeFt: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          TOP ALT (FT)
          <input
            type="text"
            inputMode="numeric"
            data-testid="weather-cells-top-altitude-input"
            value={draft.topAltitudeFt}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                topAltitudeFt: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          DRIFT SPEED (KT)
          <input
            type="text"
            inputMode="decimal"
            data-testid="weather-cells-drift-speed-input"
            value={draft.driftSpeedKt}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                driftSpeedKt: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          DRIFT HDG (DEG)
          <input
            type="text"
            inputMode="decimal"
            data-testid="weather-cells-drift-heading-input"
            value={draft.driftHeadingDeg}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                driftHeadingDeg: event.target.value,
              }));
              setDraftError(null);
            }}
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
          />
        </label>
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
