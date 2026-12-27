import {
  fetchWeather,
  type WeatherCell,
  type WindProfileLevel,
} from "@/utility/api/weather";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

type WeatherPollHandlers = {
  onCellsUpdated: (cells: WeatherCell[]) => void;
  onWindProfileUpdated?: (levels: WindProfileLevel[]) => void;
};

function ignoreWindProfileUpdate(levels: WindProfileLevel[]): void {
  void levels;
}

export function startWeatherPoll(handlers: WeatherPollHandlers): () => void {
  const abortController = new AbortController();
  let inFlight = false;

  const pullOnce = () => {
    if (inFlight || abortController.signal.aborted) {
      return;
    }
    inFlight = true;
    void fetchWeather(abortController.signal)
      .then((result) => {
        if (abortController.signal.aborted) {
          return;
        }
        if (result.ok) {
          handlers.onCellsUpdated(result.data.cells);
          const notifyWindProfile =
            handlers.onWindProfileUpdated ?? ignoreWindProfileUpdate;
          notifyWindProfile(result.data.windProfile ?? []);
        }
      })
      .finally(() => {
        inFlight = false;
      });
  };

  pullOnce();
  const intervalId = setInterval(
    pullOnce,
    GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
  );

  return () => {
    clearInterval(intervalId);
    abortController.abort();
  };
}
