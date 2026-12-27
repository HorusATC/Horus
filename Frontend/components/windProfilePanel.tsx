"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  fetchWindProfile,
  updateWindProfile,
  windProfileLoadErrorMessage,
  type WindProfileLevel,
} from "@/utility/api/scenarioWindProfile";
import {
  DEFAULT_WIND_PROFILE_DRAFT,
  MAX_WIND_PROFILE_LEVELS,
  canAddWindProfileLevel,
  formatWindProfileListLine,
  parseWindProfileLevelDraft,
  parseWindProfileLevelsForApply,
  windProfileDraftFromLevel,
  type WindProfileDraftFields,
} from "@/utility/weather/windProfileDraft";
import {
  applySortedWindProfileLevelsToRows,
  canStartWindProfileEdit,
  initialWindProfilePanelAlive,
  initialWindProfileRequestInFlight,
  initialWindProfileRequestUnlocked,
  nextWindProfileListGeneration,
  reconcileWindProfileEditorRowId,
  runWindProfileMountLoad,
  runWindProfileMutationCompletion,
  shouldApplyWindProfilePollResult,
  shouldCommitWindProfileMutationResult,
  siblingAltitudesForRow,
  syncWindProfileRows,
  tryAcquireWindProfileRequestLock,
  type WindProfileRow,
} from "@/utility/weather/windProfileMutation";
import { allocateWeatherRowId } from "@/utility/scenario/scenarioWeatherDraft";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

type DraftFieldChange = (
  field: keyof WindProfileDraftFields,
  value: string
) => void;

const WindProfileDraftInputs: React.FC<{
  draft: WindProfileDraftFields;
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
        ALTITUDE (FT)
        <input
          type="text"
          inputMode="numeric"
          data-testid={`${testIdPrefix}-altitude-input`}
          value={draft.altitudeFt}
          onChange={(event) => {
            onFieldChange("altitudeFt", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        DIRECTION (DEG)
        <input
          type="text"
          inputMode="numeric"
          data-testid={`${testIdPrefix}-direction-input`}
          value={draft.directionDeg}
          onChange={(event) => {
            onFieldChange("directionDeg", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
      <label className={labelClassName}>
        SPEED (KT)
        <input
          type="text"
          inputMode="numeric"
          data-testid={`${testIdPrefix}-speed-input`}
          value={draft.speedKt}
          onChange={(event) => {
            onFieldChange("speedKt", event.target.value);
          }}
          className={inputClassName}
        />
      </label>
    </div>
  );
};

const WindProfilePanel: React.FC = () => {
  const [rows, setRows] = useState<WindProfileRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [requestInFlight, setRequestInFlight] = useState(
    initialWindProfileRequestInFlight()
  );
  const [draft, setDraft] = useState<WindProfileDraftFields>(
    DEFAULT_WIND_PROFILE_DRAFT
  );
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<WindProfileDraftFields>(
    DEFAULT_WIND_PROFILE_DRAFT
  );
  const aliveRef = useRef(initialWindProfilePanelAlive());
  const requestLockRef = useRef(initialWindProfileRequestUnlocked());
  const listGenerationRef = useRef(0);
  const pollInFlightRef = useRef(initialWindProfileRequestUnlocked());
  const editingRowIdRef = useRef<string | null>(null);
  const unappliedRef = useRef(false);

  const bumpListGeneration = () => {
    listGenerationRef.current = nextWindProfileListGeneration(
      listGenerationRef.current
    );
  };

  const closeEditor = () => {
    editingRowIdRef.current = null;
    setEditingRowId(null);
    setEditError(null);
  };

  const applyLevelsToRows = (levels: WindProfileLevel[]) => {
    bumpListGeneration();
    setRows((previous) => syncWindProfileRows(previous, levels));
    setLoadError(null);
  };

  const applyLevelsToRowsRef = useRef(applyLevelsToRows);
  applyLevelsToRowsRef.current = applyLevelsToRows;

  const markUnappliedChanges = () => {
    unappliedRef.current = true;
    bumpListGeneration();
  };

  const beginRequest = (): boolean => {
    if (!tryAcquireWindProfileRequestLock(requestLockRef)) {
      return false;
    }
    bumpListGeneration();
    setRequestInFlight(initialWindProfileRequestInFlight());
    return true;
  };

  const endRequest = () => {
    requestLockRef.current = initialWindProfileRequestUnlocked();
    setRequestInFlight(initialWindProfileRequestUnlocked());
  };

  useEffect(() => {
    aliveRef.current = initialWindProfilePanelAlive();
    const abortController = new AbortController();
    requestLockRef.current = initialWindProfileRequestInFlight();
    setRequestInFlight(initialWindProfileRequestInFlight());
    const loadOnMount = async () => {
      const result = await fetchWindProfile(abortController.signal);
      runWindProfileMountLoad(
        {
          alive: aliveRef.current,
          aborted: abortController.signal.aborted,
        },
        result,
        {
          onSuccess: (levels) => {
            applyLevelsToRowsRef.current(levels);
          },
          onError: (message) => {
            setLoadError(windProfileLoadErrorMessage(message));
          },
          onSettled: () => {
            requestLockRef.current = initialWindProfileRequestUnlocked();
            setRequestInFlight(initialWindProfileRequestUnlocked());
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
      void fetchWindProfile(pollAbortController.signal)
        .then((result) => {
          if (
            !shouldApplyWindProfilePollResult({
              alive: aliveRef.current,
              aborted: pollAbortController.signal.aborted,
              locked: requestLockRef.current,
              editorOpen: editingRowIdRef.current !== null,
              unapplied: unappliedRef.current,
              startedGeneration,
              currentGeneration: listGenerationRef.current,
            })
          ) {
            return;
          }
          if (result.ok) {
            applyLevelsToRowsRef.current(result.data.levels);
          }
        })
        .finally(() => {
          pollInFlightRef.current = initialWindProfileRequestUnlocked();
        });
    }, GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);

    return () => {
      aliveRef.current = false;
      requestLockRef.current = initialWindProfileRequestUnlocked();
      abortController.abort();
      clearInterval(pollIntervalId);
      pollAbortController.abort();
    };
  }, []);

  const onAddLevel = () => {
    const parsed = parseWindProfileLevelDraft(
      draft,
      siblingAltitudesForRow(rows, null)
    );
    if (!parsed.ok) {
      setDraftError(parsed.message);
      return;
    }
    setDraftError(null);
    setActionError(null);
    const nextRows = applySortedWindProfileLevelsToRows([
      ...rows,
      { id: allocateWeatherRowId(), level: parsed.level },
    ]);
    markUnappliedChanges();
    setRows(nextRows);
  };

  const onRemove = (rowId: string) => {
    if (requestLockRef.current) {
      return;
    }
    setActionError(null);
    const nextRows = rows.filter((row) => row.id !== rowId);
    markUnappliedChanges();
    setRows(nextRows);
    const nextEditingRowId = reconcileWindProfileEditorRowId(
      editingRowIdRef.current,
      new Set(nextRows.map((row) => row.id))
    );
    if (nextEditingRowId !== editingRowIdRef.current) {
      closeEditor();
    }
  };

  const onStartEdit = (rowId: string) => {
    if (!canStartWindProfileEdit(requestLockRef.current, editingRowId)) {
      return;
    }
    const row = rows.find((entry) => entry.id === rowId);
    if (row === undefined) {
      return;
    }
    editingRowIdRef.current = rowId;
    bumpListGeneration();
    setEditingRowId(rowId);
    setEditDraft(windProfileDraftFromLevel(row.level));
    setEditError(null);
  };

  const onCancelEdit = () => {
    closeEditor();
  };

  const onSaveEdit = (rowId: string) => {
    const parsed = parseWindProfileLevelDraft(
      editDraft,
      siblingAltitudesForRow(rows, rowId)
    );
    if (!parsed.ok) {
      setEditError(parsed.message);
      return;
    }
    setEditError(null);
    setActionError(null);
    const nextRows = applySortedWindProfileLevelsToRows(
      rows.map((row) =>
        row.id === rowId ? { id: row.id, level: parsed.level } : row
      )
    );
    markUnappliedChanges();
    setRows(nextRows);
    closeEditor();
  };

  const onApply = async () => {
    if (editingRowIdRef.current !== null) {
      return;
    }
    const levels = rows.map((row) => row.level);
    const validated = parseWindProfileLevelsForApply(levels);
    if (!validated.ok) {
      setActionError(validated.message);
      return;
    }
    if (!beginRequest()) {
      return;
    }
    setActionError(null);
    setDraftError(null);
    const fresh = await fetchWindProfile();
    if (!shouldCommitWindProfileMutationResult(aliveRef.current)) {
      return;
    }
    if (!fresh.ok) {
      endRequest();
      if (fresh.kind === "aborted") {
        return;
      }
      setActionError(windProfileLoadErrorMessage(fresh.message));
      return;
    }
    const result = await updateWindProfile(validated.levels);
    runWindProfileMutationCompletion(aliveRef.current, result, {
      onSettled: endRequest,
      onSuccess: (levels) => {
        unappliedRef.current = false;
        applyLevelsToRows(levels);
      },
      onError: (message) => {
        setActionError(message);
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

  const atLevelCap = !canAddWindProfileLevel(rows.length);
  const mutationsDisabled = requestInFlight;
  const editOpen = editingRowId !== null;

  return (
    <div
      data-testid="wind-profile-panel"
      className="bg-atc-surface border border-atc-border rounded-lg p-3 w-full max-w-80"
    >
      <h3 className="text-xs font-bold text-atc-text font-mono tracking-wider whitespace-nowrap mb-2">
        {`WIND PROFILE (${rows.length})`}
      </h3>

      {loadError !== null ? (
        <p
          role="alert"
          data-testid="wind-profile-load-error"
          className="mb-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {loadError}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p
          data-testid="wind-profile-empty"
          className="mb-3 text-[10px] font-mono text-atc-text-muted text-center"
        >
          NO LEVELS
        </p>
      ) : (
        <ol
          data-testid="wind-profile-list"
          className="flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90 mb-3"
        >
          {rows.map((row, index) => (
            <li
              key={row.id}
              data-testid={`wind-profile-row-${index}`}
              className="border-t border-atc-border/60 pt-2 first:border-t-0 first:pt-0"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  data-testid={`wind-profile-row-label-${index}`}
                  className="break-words"
                >
                  {formatWindProfileListLine(index, row.level)}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid={`wind-profile-edit-${index}`}
                    disabled={
                      mutationsDisabled || (editOpen && editingRowId !== row.id)
                    }
                    onClick={() => {
                      onStartEdit(row.id);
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
                    data-testid={`wind-profile-remove-${index}`}
                    disabled={mutationsDisabled}
                    onClick={() => {
                      onRemove(row.id);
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
              {editingRowId === row.id ? (
                <div
                  data-testid={`wind-profile-edit-form-${index}`}
                  className="mt-2 flex flex-col space-y-2"
                >
                  <WindProfileDraftInputs
                    draft={editDraft}
                    testIdPrefix="wind-profile-edit"
                    onFieldChange={onEditDraftFieldChange}
                  />
                  {editError !== null ? (
                    <p
                      role="alert"
                      data-testid="wind-profile-edit-error"
                      className="text-[10px] font-mono text-atc-danger text-center"
                    >
                      {editError}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="wind-profile-edit-save-button"
                      disabled={mutationsDisabled}
                      onClick={() => {
                        onSaveEdit(row.id);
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
                      data-testid="wind-profile-edit-cancel-button"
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
        <WindProfileDraftInputs
          draft={draft}
          testIdPrefix="wind-profile"
          onFieldChange={onAddDraftFieldChange}
        />
      </div>

      {atLevelCap ? (
        <p
          data-testid="wind-profile-cap-notice"
          className="mb-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {`Maximum ${MAX_WIND_PROFILE_LEVELS} wind profile levels`}
        </p>
      ) : null}

      {draftError !== null ? (
        <p
          role="alert"
          data-testid="wind-profile-draft-error"
          className="mb-2 text-[10px] font-mono text-atc-danger text-center"
        >
          {draftError}
        </p>
      ) : null}

      <button
        type="button"
        data-testid="wind-profile-add"
        disabled={mutationsDisabled || atLevelCap}
        onClick={onAddLevel}
        className="w-full px-3 py-2 mb-2 bg-atc-accent text-white font-bold text-xs
                   rounded border border-transparent font-mono tracking-wider
                   transition-colors duration-200
                   hover:bg-atc-accent-hover
                   focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        ADD LEVEL
      </button>

      <button
        type="button"
        data-testid="wind-profile-apply"
        disabled={mutationsDisabled || editOpen}
        onClick={() => {
          void onApply();
        }}
        className="w-full px-3 py-2 bg-atc-surface-elevated border border-atc-border text-atc-text font-bold text-xs
                   rounded font-mono tracking-wider
                   transition-colors duration-200
                   hover:border-atc-accent
                   focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        APPLY
      </button>

      {actionError !== null ? (
        <p
          role="alert"
          data-testid="wind-profile-action-error"
          className="mt-2 text-[10px] font-mono text-atc-warning text-center"
        >
          {actionError}
        </p>
      ) : null}
    </div>
  );
};

export default WindProfilePanel;
