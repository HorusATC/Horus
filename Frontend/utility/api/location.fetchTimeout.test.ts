import { fetchAircraftLocation } from "@/utility/api/location";
import type { DisplayRange } from "@/context/displayRangeContext";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

describe("fetchAircraftLocation timeout", () => {
  const center = { latitude: 35.0, longitude: 139.0 };
  const range: DisplayRange = { range: 400 };

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns { kind: error } when the request hangs past LOCATION_FETCH_TIMEOUT_MS", async () => {
    jest.useFakeTimers();
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        });
      }
    );
    global.fetch = fetchMock;

    const pending = fetchAircraftLocation([], center, range);
    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_FETCH_TIMEOUT_MS
    );
    await expect(pending).resolves.toEqual({ kind: "error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? [];
    expect(requestUrl).toBe("/api/aircraft/location/all");
    expect(requestInit?.signal).toBeInstanceOf(AbortSignal);
  });
});
