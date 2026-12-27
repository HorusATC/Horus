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
  weatherEditKeepsFreshCoordinate,
  runWeatherMountLoad,
  runWeatherMutationCompletion,
  shouldApplyWeatherMountResult,
  shouldApplyWeatherPollResult,
  shouldCommitWeatherMutationResult,
  tryAcquireWeatherRequestLock,
} from "@/utility/weather/weatherCellMutation";
import { MAX_WEATHER_CELLS } from "@/utility/weather/weatherCellDraft";
import type { WeatherCell } from "@/utility/api/weather";

const sampleCell = (latitude: number): WeatherCell => ({
  latitude,
  longitude: 139.78,
  radiusNm: 10,
  intensity: "MODERATE",
  baseAltitudeFt: null,
  topAltitudeFt: null,
});

describe("planWeatherCellAdd", () => {
  it("appends the new cell when under the cap", () => {
    const fresh = [sampleCell(35.55)];
    const added = sampleCell(34.1);
    expect(planWeatherCellAdd(fresh, added)).toEqual({
      kind: "put",
      cells: [fresh[0], added],
    });
  });

  it("returns at-cap with the fresh list when already full", () => {
    const fresh = Array.from({ length: MAX_WEATHER_CELLS }, (_, index) =>
      sampleCell(35 + index * 0.01)
    );
    expect(planWeatherCellAdd(fresh, sampleCell(0))).toEqual({
      kind: "at-cap",
      cells: fresh,
    });
  });
});

describe("planWeatherCellRemove", () => {
  it("filters the selected index from the fresh list", () => {
    const fresh = [sampleCell(35.55), sampleCell(35.6)];
    expect(planWeatherCellRemove(fresh, 0)).toEqual({
      kind: "put",
      cells: [fresh[1]],
    });
  });

  it("returns index-out-of-range with the fresh list when the index is past the end", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellRemove(fresh, 1)).toEqual({
      kind: "index-out-of-range",
      cells: fresh,
    });
  });

  it("returns index-out-of-range for a negative index", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellRemove(fresh, -1)).toEqual({
      kind: "index-out-of-range",
      cells: fresh,
    });
  });
});

describe("planWeatherCellEdit", () => {
  it("replaces the index and keeps fresh coordinates when both flags are set", () => {
    const fresh = [
      {
        ...sampleCell(35.6501),
        longitude: 139.8902,
        driftSpeedKt: 40,
        driftHeadingDeg: 90,
      },
      sampleCell(35.6),
    ];
    const edited = {
      latitude: 35.55,
      longitude: 139.78,
      radiusNm: 12,
      intensity: "HEAVY" as const,
      driftSpeedKt: 40,
      driftHeadingDeg: 90,
    };
    expect(planWeatherCellEdit(fresh, 0, edited, true, true)).toEqual({
      kind: "put",
      cells: [
        {
          ...edited,
          latitude: 35.6501,
          longitude: 139.8902,
        },
        fresh[1],
      ],
    });
  });

  it("uses the edited latitude when keepFreshLatitude is false", () => {
    const fresh = [
      {
        ...sampleCell(35.6501),
        longitude: 139.8902,
      },
    ];
    const edited = {
      latitude: 34.1,
      longitude: 139.78,
      radiusNm: 10,
      intensity: "MODERATE" as const,
    };
    expect(planWeatherCellEdit(fresh, 0, edited, false, true)).toEqual({
      kind: "put",
      cells: [
        {
          latitude: 34.1,
          longitude: 139.8902,
          radiusNm: 10,
          intensity: "MODERATE",
        },
      ],
    });
  });

  it("uses the edited longitude when keepFreshLongitude is false", () => {
    const fresh = [
      {
        ...sampleCell(35.6501),
        longitude: 139.8902,
      },
    ];
    const edited = {
      latitude: 35.55,
      longitude: 138.2,
      radiusNm: 10,
      intensity: "LIGHT" as const,
    };
    expect(planWeatherCellEdit(fresh, 0, edited, true, false)).toEqual({
      kind: "put",
      cells: [
        {
          latitude: 35.6501,
          longitude: 138.2,
          radiusNm: 10,
          intensity: "LIGHT",
        },
      ],
    });
  });

  it("uses both edited coordinates when neither keep-fresh flag is set", () => {
    const fresh = [sampleCell(35.6501)];
    const edited = {
      latitude: 34.1,
      longitude: 138.2,
      radiusNm: 10,
      intensity: "HEAVY" as const,
    };
    expect(planWeatherCellEdit(fresh, 0, edited, false, false)).toEqual({
      kind: "put",
      cells: [edited],
    });
  });

  it("preserves other fresh cells at their indices", () => {
    const fresh = [sampleCell(35.55), sampleCell(35.6), sampleCell(35.7)];
    const edited = {
      latitude: 1,
      longitude: 2,
      radiusNm: 5,
      intensity: "EXTREME" as const,
    };
    expect(planWeatherCellEdit(fresh, 1, edited, false, false)).toEqual({
      kind: "put",
      cells: [fresh[0], edited, fresh[2]],
    });
  });

  it("returns index-out-of-range with the fresh list when the index is past the end", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellEdit(fresh, 1, sampleCell(0), true, true)).toEqual({
      kind: "index-out-of-range",
      cells: fresh,
    });
  });

  it("returns index-out-of-range for a negative index", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellEdit(fresh, -1, sampleCell(0), false, false)).toEqual(
      {
        kind: "index-out-of-range",
        cells: fresh,
      }
    );
  });
});

describe("canStartWeatherCellEdit", () => {
  it("allows edit only when unlocked and no editor is open", () => {
    expect(canStartWeatherCellEdit(false, null)).toBe(true);
    expect(canStartWeatherCellEdit(true, null)).toBe(false);
    expect(canStartWeatherCellEdit(false, 0)).toBe(false);
    expect(canStartWeatherCellEdit(true, 0)).toBe(false);
    expect(canStartWeatherCellEdit(false, 2)).toBe(false);
  });
});

describe("weatherEditKeepsFreshCoordinate", () => {
  it("keeps fresh coordinates only when the draft text matches the baseline", () => {
    expect(weatherEditKeepsFreshCoordinate("35.55", "35.55")).toBe(true);
    expect(weatherEditKeepsFreshCoordinate("35.55", "35.5500")).toBe(false);
    expect(weatherEditKeepsFreshCoordinate("35.55", "34.1")).toBe(false);
    expect(weatherEditKeepsFreshCoordinate("", "")).toBe(true);
    expect(weatherEditKeepsFreshCoordinate("", "0")).toBe(false);
  });
});

describe("reconcileWeatherEditingIndex", () => {
  it("closes when the removed index is the open editor", () => {
    expect(reconcileWeatherEditingIndex(0, 2, { removedIndex: 0 })).toBeNull();
    expect(reconcileWeatherEditingIndex(1, 2, { removedIndex: 1 })).toBeNull();
    expect(reconcileWeatherEditingIndex(2, 2, { removedIndex: 2 })).toBeNull();
  });

  it("decrements when a lower index is removed", () => {
    expect(reconcileWeatherEditingIndex(1, 2, { removedIndex: 0 })).toBe(0);
    expect(reconcileWeatherEditingIndex(2, 2, { removedIndex: 0 })).toBe(1);
    expect(reconcileWeatherEditingIndex(2, 2, { removedIndex: 1 })).toBe(1);
  });

  it("keeps the index when a higher index is removed", () => {
    expect(reconcileWeatherEditingIndex(0, 2, { removedIndex: 1 })).toBe(0);
    expect(reconcileWeatherEditingIndex(1, 2, { removedIndex: 2 })).toBe(1);
  });

  it("closes when the next list length no longer covers the editing index", () => {
    expect(reconcileWeatherEditingIndex(2, 2)).toBeNull();
    expect(reconcileWeatherEditingIndex(1, 1)).toBeNull();
    expect(reconcileWeatherEditingIndex(0, 0)).toBeNull();
    expect(reconcileWeatherEditingIndex(2, 1, { removedIndex: 0 })).toBeNull();
  });

  it("keeps a still-valid index when the list is only replaced", () => {
    expect(reconcileWeatherEditingIndex(0, 1)).toBe(0);
    expect(reconcileWeatherEditingIndex(1, 3)).toBe(1);
    expect(reconcileWeatherEditingIndex(0, 3, { removedIndex: 2 })).toBe(0);
  });

  it("does not treat a missing removal as removing index 0", () => {
    expect(reconcileWeatherEditingIndex(0, 3)).toBe(0);
    expect(reconcileWeatherEditingIndex(1, 3)).toBe(1);
  });
});

describe("nextWeatherListGeneration", () => {
  it("returns the next strictly increasing generation", () => {
    expect(nextWeatherListGeneration(0)).toBe(1);
    expect(nextWeatherListGeneration(3)).toBe(4);
    expect(nextWeatherListGeneration(-1)).toBe(0);
  });
});

describe("request lock helpers", () => {
  it("starts unlocked, alive, and in-flight for mount", () => {
    expect(initialWeatherRequestUnlocked()).toBe(false);
    expect(initialWeatherPanelAlive()).toBe(true);
    expect(initialWeatherRequestInFlight()).toBe(true);
    expect(initialWeatherRequestInFlight()).toBe(
      !initialWeatherRequestUnlocked()
    );
  });

  it("acquires once then rejects until released", () => {
    const lockRef = { current: initialWeatherRequestUnlocked() };
    expect(tryAcquireWeatherRequestLock(lockRef)).toBe(true);
    expect(lockRef.current).toBe(true);
    expect(tryAcquireWeatherRequestLock(lockRef)).toBe(false);
    lockRef.current = false;
    expect(tryAcquireWeatherRequestLock(lockRef)).toBe(true);
  });
});

describe("shouldCommitWeatherMutationResult", () => {
  it("commits only while the panel is still mounted", () => {
    expect(shouldCommitWeatherMutationResult(true)).toBe(true);
    expect(shouldCommitWeatherMutationResult(false)).toBe(false);
  });
});

describe("shouldApplyWeatherMountResult", () => {
  it("applies only when alive and not aborted", () => {
    expect(shouldApplyWeatherMountResult({ alive: true, aborted: false })).toBe(
      true
    );
    expect(
      shouldApplyWeatherMountResult({ alive: false, aborted: false })
    ).toBe(false);
    expect(shouldApplyWeatherMountResult({ alive: true, aborted: true })).toBe(
      false
    );
    expect(shouldApplyWeatherMountResult({ alive: false, aborted: true })).toBe(
      false
    );
  });
});

describe("runWeatherMountLoad", () => {
  it("ignores the result when the panel is inactive", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMountLoad(
      { alive: false, aborted: false },
      { ok: true, data: { cells: [sampleCell(35.55)] } },
      { onSuccess, onError, onSettled }
    );
    runWeatherMountLoad(
      { alive: true, aborted: true },
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("reports success and settles when active", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    const cells = [sampleCell(35.55)];
    runWeatherMountLoad(
      { alive: true, aborted: false },
      { ok: true, data: { cells } },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).toHaveBeenCalledWith(cells);
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("reports non-aborted errors and settles when active", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMountLoad(
      { alive: true, aborted: false },
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("HTTP 500");
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("settles without an error message when the result is aborted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMountLoad(
      { alive: true, aborted: false },
      { ok: false, kind: "aborted", message: "Request aborted" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).toHaveBeenCalledTimes(1);
  });
});

describe("runWeatherMutationCompletion", () => {
  it("ignores the result when the panel is unmounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMutationCompletion(
      false,
      { ok: true, data: { cells: [sampleCell(35.55)] } },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("settles then applies success while mounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    const cells = [sampleCell(35.55)];
    runWeatherMutationCompletion(
      true,
      { ok: true, data: { cells } },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(cells);
    expect(onError).not.toHaveBeenCalled();
  });

  it("settles then reports non-aborted errors while mounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMutationCompletion(
      true,
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("HTTP 500");
  });

  it("settles without an error message when the result is aborted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWeatherMutationCompletion(
      true,
      { ok: false, kind: "aborted", message: "Request aborted" },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("shouldApplyWeatherPollResult", () => {
  it("applies only when alive, not aborted, unlocked, and generation matches", () => {
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(true);
    expect(
      shouldApplyWeatherPollResult({
        alive: false,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: true,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: true,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 4,
      })
    ).toBe(false);
  });
});
