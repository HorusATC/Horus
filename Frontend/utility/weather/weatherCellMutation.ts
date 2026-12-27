import type { WeatherCell } from "@/utility/api/weather";
import { canAddWeatherCell } from "@/utility/weather/weatherCellDraft";

type WeatherCellAddPlan =
  | { kind: "put"; cells: WeatherCell[] }
  | { kind: "at-cap"; cells: WeatherCell[] };

type WeatherCellRemovePlan =
  | { kind: "put"; cells: WeatherCell[] }
  | { kind: "index-out-of-range"; cells: WeatherCell[] };

type WeatherMountLoadResult =
  | { ok: true; data: { cells: WeatherCell[] } }
  | { ok: false; kind: string; message: string };

type WeatherMountLoadActions = {
  onSuccess: (cells: WeatherCell[]) => void;
  onError: (message: string) => void;
  onSettled: () => void;
};

export function initialWeatherRequestUnlocked(): boolean {
  return false;
}

export function initialWeatherPanelAlive(): boolean {
  return true;
}

export function initialWeatherRequestInFlight(): boolean {
  return !initialWeatherRequestUnlocked();
}

export function tryAcquireWeatherRequestLock(lockRef: {
  current: boolean;
}): boolean {
  if (lockRef.current) {
    return false;
  }
  lockRef.current = true;
  return true;
}

export function shouldCommitWeatherMutationResult(alive: boolean): boolean {
  return alive;
}

export function shouldApplyWeatherMountResult(state: {
  alive: boolean;
  aborted: boolean;
}): boolean {
  return state.alive && !state.aborted;
}

export function runWeatherMountLoad(
  state: { alive: boolean; aborted: boolean },
  result: WeatherMountLoadResult,
  actions: WeatherMountLoadActions
): void {
  if (!shouldApplyWeatherMountResult(state)) {
    return;
  }
  if (result.ok) {
    actions.onSuccess(result.data.cells);
  } else if (result.kind !== "aborted") {
    actions.onError(result.message);
  }
  actions.onSettled();
}

export function runWeatherMutationCompletion(
  alive: boolean,
  result: WeatherMountLoadResult,
  actions: WeatherMountLoadActions
): void {
  if (!shouldCommitWeatherMutationResult(alive)) {
    return;
  }
  actions.onSettled();
  if (result.ok) {
    actions.onSuccess(result.data.cells);
  } else if (result.kind !== "aborted") {
    actions.onError(result.message);
  }
}

export function planWeatherCellAdd(
  freshCells: WeatherCell[],
  newCell: WeatherCell
): WeatherCellAddPlan {
  if (!canAddWeatherCell(freshCells.length)) {
    return { kind: "at-cap", cells: freshCells };
  }
  return { kind: "put", cells: [...freshCells, newCell] };
}

export function planWeatherCellRemove(
  freshCells: WeatherCell[],
  index: number
): WeatherCellRemovePlan {
  if (index < 0 || index >= freshCells.length) {
    return { kind: "index-out-of-range", cells: freshCells };
  }
  return {
    kind: "put",
    cells: freshCells.filter((_, cellIndex) => cellIndex !== index),
  };
}

type WeatherCellEditPlan =
  | { kind: "put"; cells: WeatherCell[] }
  | { kind: "index-out-of-range"; cells: WeatherCell[] };

export function planWeatherCellEdit(
  freshCells: WeatherCell[],
  index: number,
  editedCell: WeatherCell,
  keepFreshLatitude: boolean,
  keepFreshLongitude: boolean
): WeatherCellEditPlan {
  const freshCell = freshCells[index];
  if (freshCell === undefined) {
    return { kind: "index-out-of-range", cells: freshCells };
  }
  const replaced: WeatherCell = {
    ...editedCell,
    latitude: keepFreshLatitude ? freshCell.latitude : editedCell.latitude,
    longitude: keepFreshLongitude ? freshCell.longitude : editedCell.longitude,
  };
  return {
    kind: "put",
    cells: freshCells.map((cell, cellIndex) =>
      cellIndex === index ? replaced : cell
    ),
  };
}

export function canStartWeatherCellEdit(
  requestLocked: boolean,
  editingIndex: number | null
): boolean {
  return !requestLocked && editingIndex === null;
}

export function weatherEditKeepsFreshCoordinate(
  baselineText: string,
  draftText: string
): boolean {
  return draftText === baselineText;
}

export function reconcileWeatherEditingIndex(
  editingIndex: number | null,
  nextCellCount: number,
  removedIndex?: number
): number | null {
  if (editingIndex === null) {
    return null;
  }
  let nextEditingIndex = editingIndex;
  if (removedIndex !== undefined) {
    if (removedIndex === editingIndex) {
      return null;
    }
    if (removedIndex < editingIndex) {
      nextEditingIndex = editingIndex - 1;
    }
  }
  if (nextCellCount <= nextEditingIndex) {
    return null;
  }
  return nextEditingIndex;
}

export function nextWeatherListGeneration(current: number): number {
  return current + 1;
}

export function shouldApplyWeatherPollResult(state: {
  alive: boolean;
  aborted: boolean;
  locked: boolean;
  startedGeneration: number;
  currentGeneration: number;
}): boolean {
  return (
    state.alive &&
    !state.aborted &&
    !state.locked &&
    state.startedGeneration === state.currentGeneration
  );
}
