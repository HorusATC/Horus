import {
  weatherCellsLoadErrorMessage,
  type WeatherCell,
} from "@/utility/api/weather";
import { canAddWeatherCell } from "@/utility/weather/weatherCellDraft";

type WeatherCellAddPlan =
  | { kind: "put"; cells: WeatherCell[] }
  | { kind: "at-cap"; cells: WeatherCell[] };

type WeatherCellRemovePlan =
  | { kind: "put"; cells: WeatherCell[] }
  | { kind: "index-out-of-range"; cells: WeatherCell[] };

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

export function shouldApplyWeatherPollResult(state: {
  alive: boolean;
  aborted: boolean;
  locked: boolean;
}): boolean {
  return state.alive && !state.aborted && !state.locked;
}

export function isWeatherMutationFetchAborted(kind: string): boolean {
  return kind === "aborted";
}

export function weatherMutationFetchErrorMessage(message: string): string {
  return weatherCellsLoadErrorMessage(message);
}
