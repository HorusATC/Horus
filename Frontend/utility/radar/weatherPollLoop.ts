import { fetchWeather, type WeatherCell } from "@/utility/api/weather";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

type WeatherPollHandlers = {
  onCellsUpdated: (cells: WeatherCell[]) => void;
  intervalMs?: number;
};

export function startWeatherPoll(handlers: WeatherPollHandlers): () => void {
  const abortController = new AbortController();
  let inFlight = false;
  const intervalMs =
    handlers.intervalMs ?? GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL;

  const intervalId = setInterval(() => {
    if (inFlight || abortController.signal.aborted) {
      return;
    }
    inFlight = true;
    void fetchWeather(abortController.signal)
      .then((result) => {
        if (result.ok) {
          handlers.onCellsUpdated(result.data.cells);
        }
      })
      .finally(() => {
        inFlight = false;
      });
  }, intervalMs);

  return () => {
    clearInterval(intervalId);
    abortController.abort();
  };
}
