"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AUTO_SPAWN_POLL_INTERVAL_MS,
  fetchAutoSpawnStatus,
  startAutoSpawn,
  stopAutoSpawn,
  type AutoSpawnStatusDto,
} from "@/utility/api/autoSpawn";
import {
  formatCountdown,
  formatSimTime,
} from "@/utility/scenario/scheduledSpawnFormat";
import {
  AUTO_SPAWN_DIFFICULTY_IDS,
  AUTO_SPAWN_DIFFICULTY_PRESETS,
  DEFAULT_AUTO_SPAWN_DIFFICULTY_ID,
  type AutoSpawnDifficultyId,
} from "@/utility/scenario/autoSpawnDifficultyPresets";
import {
  AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS,
  AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS,
  AUTO_SPAWN_TEMPLATE_SET_OPTIONS,
  DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS,
  DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT,
  DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID,
  templatesForAutoSpawnSet,
  type AutoSpawnIntervalSeconds,
  type AutoSpawnMaxAircraft,
  type AutoSpawnTemplateSetId,
} from "@/utility/scenario/autoSpawnTemplates";
import {
  AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS,
  defaultTemplateWeights,
  formatTemplateWeightsStatus,
  remappedTemplateWeights,
  templateWeightsForStartRequest,
  type AutoSpawnTemplateWeight,
} from "@/utility/scenario/autoSpawnTemplateWeights";

const INITIAL_STATUS: AutoSpawnStatusDto = {
  enabled: false,
  simTimeSeconds: 0,
  skippedCount: 0,
  spawnedCount: 0,
  templateCount: 0,
  intervalSeconds: null,
  maxAircraft: null,
  nextSpawnSimTimeSeconds: null,
  seed: null,
};

function nextSpawnRemainingSeconds(status: AutoSpawnStatusDto): number {
  if (
    status.nextSpawnSimTimeSeconds === null ||
    status.nextSpawnSimTimeSeconds === undefined
  ) {
    return 0;
  }
  return status.nextSpawnSimTimeSeconds - status.simTimeSeconds;
}

function callsignsForTemplateSet(id: AutoSpawnTemplateSetId): string[] {
  return templatesForAutoSpawnSet(id).map(
    (template) => template.flightPlan.callsign
  );
}

const AutoSpawnPanel: React.FC = () => {
  const [status, setStatus] = useState<AutoSpawnStatusDto>(INITIAL_STATUS);
  const [pollError, setPollError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [requestInFlight, setRequestInFlight] = useState(false);
  const [difficultyId, setDifficultyId] = useState<AutoSpawnDifficultyId>(
    DEFAULT_AUTO_SPAWN_DIFFICULTY_ID
  );
  const [intervalSeconds, setIntervalSeconds] =
    useState<AutoSpawnIntervalSeconds>(DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS);
  const [maxAircraft, setMaxAircraft] = useState<AutoSpawnMaxAircraft>(
    DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT
  );
  const [templateSetId, setTemplateSetId] = useState<AutoSpawnTemplateSetId>(
    DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID
  );
  const [templateWeights, setTemplateWeights] = useState<number[]>(() =>
    defaultTemplateWeights(
      templatesForAutoSpawnSet(DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID).length
    )
  );
  const aliveRef = useRef(true);
  const requestIdRef = useRef(0);
  const statusEpochRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const abortController = new AbortController();

    const poll = async () => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      const epochAtStart = statusEpochRef.current;
      const result = await fetchAutoSpawnStatus(abortController.signal);
      if (!aliveRef.current || abortController.signal.aborted) {
        return;
      }
      if (
        requestIdRef.current === requestId &&
        statusEpochRef.current === epochAtStart
      ) {
        if (result.ok) {
          setStatus(result.data);
          setPollError(null);
        } else if (result.kind !== "aborted") {
          setPollError(result.message);
        }
      }
      if (!aliveRef.current || abortController.signal.aborted) {
        return;
      }
      timeoutId = setTimeout(() => {
        void poll();
      }, AUTO_SPAWN_POLL_INTERVAL_MS);
    };

    void poll();

    return () => {
      aliveRef.current = false;
      requestIdRef.current += 1;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      abortController.abort();
    };
  }, []);

  const selectedTemplates = templatesForAutoSpawnSet(templateSetId);
  const runningMixLabel = formatTemplateWeightsStatus(status.templateWeights);

  const onTemplateSetChange = (nextId: AutoSpawnTemplateSetId) => {
    const previousCallsigns = callsignsForTemplateSet(templateSetId);
    const nextCallsigns = callsignsForTemplateSet(nextId);
    setTemplateWeights(
      remappedTemplateWeights(previousCallsigns, templateWeights, nextCallsigns)
    );
    setTemplateSetId(nextId);
  };

  const onStart = async () => {
    if (requestInFlight) {
      return;
    }
    setRequestInFlight(true);
    setActionError(null);
    const weightsForRequest = templateWeightsForStartRequest(templateWeights);
    const startBody: {
      intervalSeconds: number;
      maxAircraft: number;
      templates: typeof selectedTemplates;
      templateWeights?: number[];
    } = {
      intervalSeconds,
      maxAircraft,
      templates: selectedTemplates,
    };
    if (weightsForRequest !== undefined) {
      startBody.templateWeights = weightsForRequest;
    }
    const result = await startAutoSpawn(startBody);
    if (!aliveRef.current) {
      return;
    }
    setRequestInFlight(false);
    if (result.ok) {
      statusEpochRef.current += 1;
      setStatus(result.data);
      setPollError(null);
      setActionError(null);
    } else if (result.kind !== "aborted") {
      setActionError(result.message);
    }
  };

  const onStop = async () => {
    if (requestInFlight) {
      return;
    }
    setRequestInFlight(true);
    setActionError(null);
    const result = await stopAutoSpawn();
    if (!aliveRef.current) {
      return;
    }
    setRequestInFlight(false);
    if (result.ok) {
      statusEpochRef.current += 1;
      setStatus(result.data);
      setPollError(null);
      setActionError(null);
    } else if (result.kind !== "aborted") {
      setActionError(result.message);
    }
  };

  const enabled = status.enabled;
  const startLabel = enabled ? "RESTART / APPLY" : "START AUTO SPAWN";

  return (
    <div
      data-testid="auto-spawn-panel"
      className="bg-atc-surface border border-atc-border rounded-lg p-3 w-full max-w-80"
    >
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="text-xs font-bold text-atc-text font-mono tracking-wider">
          AUTO SPAWN
        </h3>
        <span
          data-testid="auto-spawn-sim-time"
          className="text-[10px] font-mono tabular-nums text-atc-text-muted whitespace-nowrap"
        >
          {`SIM ${formatSimTime(status.simTimeSeconds)}`}
        </span>
      </div>

      <div className="flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90 mb-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-atc-text-muted">STATUS</span>
          <span
            data-testid="auto-spawn-status"
            className={
              enabled
                ? "font-bold tracking-wider text-atc-accent"
                : "font-bold tracking-wider text-atc-text-muted"
            }
          >
            {enabled ? "ON" : "OFF"}
          </span>
        </div>
        {enabled ? (
          <>
            <div
              data-testid="auto-spawn-interval"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">INTERVAL</span>
              <span className="tabular-nums">{`${status.intervalSeconds ?? "—"} s`}</span>
            </div>
            <div
              data-testid="auto-spawn-cap"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">CAP</span>
              <span className="tabular-nums">{status.maxAircraft ?? "—"}</span>
            </div>
            <div
              data-testid="auto-spawn-template-count"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">TEMPLATES</span>
              <span className="tabular-nums">{status.templateCount}</span>
            </div>
            {runningMixLabel !== null ? (
              <div
                data-testid="auto-spawn-template-weights"
                className="flex items-baseline justify-between gap-2"
              >
                <span className="text-atc-text-muted">MIX</span>
                <span className="tabular-nums text-right">
                  {runningMixLabel}
                </span>
              </div>
            ) : null}
            <div
              data-testid="auto-spawn-spawned-count"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">SPAWNED</span>
              <span className="tabular-nums">{status.spawnedCount}</span>
            </div>
            <div
              data-testid="auto-spawn-skipped-count"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">SKIPPED</span>
              <span className="tabular-nums">{status.skippedCount}</span>
            </div>
            <div
              data-testid="auto-spawn-next-countdown"
              className="flex items-baseline justify-between gap-2"
            >
              <span className="text-atc-text-muted">NEXT</span>
              <span className="tabular-nums text-atc-accent">
                {formatCountdown(nextSpawnRemainingSeconds(status))}
              </span>
            </div>
          </>
        ) : null}
      </div>

      {pollError !== null ? (
        <div
          data-testid="auto-spawn-poll-error"
          className="mb-3 border border-atc-border/60 rounded p-2"
        >
          <p className="text-[10px] font-mono text-atc-warning text-center">
            AUTO SPAWN STATUS UNAVAILABLE
          </p>
          <p className="text-[10px] font-mono text-atc-text-muted text-center mt-1">
            {pollError}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col space-y-2 mb-3">
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          DIFFICULTY
          <select
            data-testid="auto-spawn-difficulty-select"
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text focus:outline-none focus:border-atc-accent"
            value={difficultyId}
            onChange={(e) => {
              const next = e.target.value as AutoSpawnDifficultyId;
              setDifficultyId(next);
              if (next === "CUSTOM") {
                return;
              }
              const preset = AUTO_SPAWN_DIFFICULTY_PRESETS[next];
              setIntervalSeconds(preset.intervalSeconds);
              setMaxAircraft(preset.maxAircraft);
            }}
          >
            {AUTO_SPAWN_DIFFICULTY_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          INTERVAL (SIM S)
          <select
            data-testid="auto-spawn-interval-select"
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
            value={intervalSeconds}
            onChange={(e) => {
              setIntervalSeconds(
                Number(e.target.value) as AutoSpawnIntervalSeconds
              );
              setDifficultyId("CUSTOM");
            }}
          >
            {AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS.map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          MAX AIRCRAFT
          <select
            data-testid="auto-spawn-max-aircraft-select"
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
            value={maxAircraft}
            onChange={(e) => {
              setMaxAircraft(Number(e.target.value) as AutoSpawnMaxAircraft);
              setDifficultyId("CUSTOM");
            }}
          >
            {AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[10px] font-mono text-atc-text-muted tracking-wider">
          TEMPLATE SET
          <select
            data-testid="auto-spawn-template-set-select"
            className="mt-1 w-full px-2 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text focus:outline-none focus:border-atc-accent"
            value={templateSetId}
            onChange={(e) =>
              onTemplateSetChange(e.target.value as AutoSpawnTemplateSetId)
            }
          >
            {AUTO_SPAWN_TEMPLATE_SET_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div
          data-testid="auto-spawn-template-weights-controls"
          className="flex flex-col space-y-1"
        >
          <span className="text-[10px] font-mono text-atc-text-muted tracking-wider">
            TEMPLATE WEIGHTS
          </span>
          {selectedTemplates.map((template, index) => {
            const callsign = template.flightPlan.callsign;
            return (
              <label
                key={`${callsign}-${index}`}
                className="flex items-center justify-between gap-2 text-[10px] font-mono text-atc-text-muted tracking-wider"
              >
                <span className="truncate">{`WEIGHT ${callsign}`}</span>
                <select
                  data-testid={`auto-spawn-template-weight-select-${index}`}
                  aria-label={`Weight for ${callsign}`}
                  className="w-14 px-1 py-1 text-xs font-mono bg-atc-surface-elevated border border-atc-border rounded text-atc-text text-center focus:outline-none focus:border-atc-accent"
                  value={templateWeights[index] ?? 1}
                  onChange={(e) => {
                    const nextWeight = Number(
                      e.target.value
                    ) as AutoSpawnTemplateWeight;
                    setTemplateWeights((current) =>
                      current.map((weight, weightIndex) =>
                        weightIndex === index ? nextWeight : weight
                      )
                    );
                  }}
                >
                  {AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS.map((weight) => (
                    <option key={weight} value={weight}>
                      {weight}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col space-y-2">
        <button
          type="button"
          data-testid="auto-spawn-start-button"
          disabled={requestInFlight}
          onClick={() => {
            void onStart();
          }}
          className="w-full px-3 py-2 bg-atc-accent text-white font-bold text-xs
                     rounded border border-transparent font-mono tracking-wider
                     transition-colors duration-200
                     hover:bg-atc-accent-hover
                     focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {startLabel}
        </button>
        <button
          type="button"
          data-testid="auto-spawn-stop-button"
          disabled={requestInFlight || !enabled}
          onClick={() => {
            void onStop();
          }}
          className="w-full px-3 py-2 bg-atc-warning text-white font-bold text-xs
                     rounded border border-transparent font-mono tracking-wider
                     transition-opacity duration-200
                     hover:opacity-90
                     focus:outline-none focus:ring-2 focus:ring-atc-warning focus:ring-offset-2 focus:ring-offset-atc-bg
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          STOP
        </button>
      </div>

      {actionError !== null ? (
        <p
          role="alert"
          data-testid="auto-spawn-action-error"
          className="mt-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {actionError}
        </p>
      ) : null}
    </div>
  );
};

export default AutoSpawnPanel;
