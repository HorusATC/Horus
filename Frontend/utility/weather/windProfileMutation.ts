import type { WindProfileLevel } from "@/utility/api/windProfile";
import {
  allocateWeatherRowId,
  resetWeatherRowIdCounterForTests,
} from "@/utility/scenario/scenarioWeatherDraft";
import { sortWindProfileLevelsAscending } from "@/utility/weather/windProfileDraft";

export type WindProfileRow = {
  id: string;
  level: WindProfileLevel;
};

type WindProfileMountLoadResult =
  | { ok: true; data: { levels: WindProfileLevel[] } }
  | { ok: false; kind: string; message: string };

type WindProfileMountLoadActions = {
  onSuccess: (levels: WindProfileLevel[]) => void;
  onError: (message: string) => void;
  onSettled: () => void;
};

export function initialWindProfileRequestUnlocked(): boolean {
  return false;
}

export function initialWindProfilePanelAlive(): boolean {
  return true;
}

export function initialWindProfileRequestInFlight(): boolean {
  return !initialWindProfileRequestUnlocked();
}

export function tryAcquireWindProfileRequestLock(lockRef: {
  current: boolean;
}): boolean {
  if (lockRef.current) {
    return false;
  }
  lockRef.current = true;
  return true;
}

export function shouldCommitWindProfileMutationResult(alive: boolean): boolean {
  return alive;
}

function shouldApplyWindProfileMountResult(state: {
  alive: boolean;
  aborted: boolean;
}): boolean {
  return state.alive && !state.aborted;
}

export function runWindProfileMountLoad(
  state: { alive: boolean; aborted: boolean },
  result: WindProfileMountLoadResult,
  actions: WindProfileMountLoadActions
): void {
  if (!shouldApplyWindProfileMountResult(state)) {
    return;
  }
  if (result.ok) {
    actions.onSuccess(result.data.levels);
  } else if (result.kind !== "aborted") {
    actions.onError(result.message);
  }
  actions.onSettled();
}

export function runWindProfileMutationCompletion(
  alive: boolean,
  result: WindProfileMountLoadResult,
  actions: WindProfileMountLoadActions
): void {
  if (!shouldCommitWindProfileMutationResult(alive)) {
    return;
  }
  actions.onSettled();
  if (result.ok) {
    actions.onSuccess(result.data.levels);
  } else if (result.kind !== "aborted") {
    actions.onError(result.message);
  }
}

export function nextWindProfileListGeneration(current: number): number {
  return current + 1;
}

export function shouldApplyWindProfilePollResult(state: {
  alive: boolean;
  aborted: boolean;
  locked: boolean;
  editorOpen: boolean;
  unapplied: boolean;
  startedGeneration: number;
  currentGeneration: number;
}): boolean {
  return (
    state.alive &&
    !state.aborted &&
    !state.locked &&
    !state.editorOpen &&
    !state.unapplied &&
    state.startedGeneration === state.currentGeneration
  );
}

function windLevelsEqual(
  left: WindProfileLevel,
  right: WindProfileLevel
): boolean {
  return (
    left.altitudeFt === right.altitudeFt &&
    left.directionDeg === right.directionDeg &&
    left.speedKt === right.speedKt
  );
}

export function rowsFromWindProfileLevels(
  levels: readonly WindProfileLevel[]
): WindProfileRow[] {
  return levels.map((level) => ({
    id: allocateWeatherRowId(),
    level,
  }));
}

export function syncWindProfileRows(
  previous: WindProfileRow[],
  levels: readonly WindProfileLevel[]
): WindProfileRow[] {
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

export function applySortedWindProfileLevelsToRows(
  rows: readonly WindProfileRow[]
): WindProfileRow[] {
  const sortedLevels = sortWindProfileLevelsAscending(
    rows.map((row) => row.level)
  );
  return syncWindProfileRows([...rows], sortedLevels);
}

export function reconcileWindProfileEditorRowId(
  editingRowId: string | null,
  rowIds: ReadonlySet<string>
): string | null {
  if (editingRowId === null) {
    return null;
  }
  if (!rowIds.has(editingRowId)) {
    return null;
  }
  return editingRowId;
}

export function canStartWindProfileEdit(
  requestLocked: boolean,
  editingRowId: string | null
): boolean {
  return !requestLocked && editingRowId === null;
}

export function siblingAltitudesForRow(
  rows: readonly WindProfileRow[],
  excludeRowId: string | null
): number[] {
  return rows
    .filter((row) => row.id !== excludeRowId)
    .map((row) => row.level.altitudeFt);
}

export { resetWeatherRowIdCounterForTests };
