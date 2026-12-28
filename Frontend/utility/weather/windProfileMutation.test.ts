import {
  applySortedWindProfileLevelsToRows,
  canStartWindProfileEdit,
  nextWindProfileListGeneration,
  reconcileWindProfileEditorRowId,
  rowsFromWindProfileLevels,
  runWindProfileMountLoad,
  runWindProfileMutationCompletion,
  shouldApplyWindProfilePollResult,
  shouldCommitWindProfileMutationResult,
  siblingAltitudesForRow,
  syncWindProfileRows,
  tryAcquireWindProfileRequestLock,
  initialWindProfilePanelAlive,
  initialWindProfileRequestInFlight,
  initialWindProfileRequestUnlocked,
  resetWeatherRowIdCounterForTests,
} from "./windProfileMutation";

describe("windProfileMutation", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
  });

  it("starts unlocked, alive, and in-flight for mount", () => {
    expect(initialWindProfileRequestUnlocked()).toBe(false);
    expect(initialWindProfilePanelAlive()).toBe(true);
    expect(initialWindProfileRequestInFlight()).toBe(true);
    expect(initialWindProfileRequestInFlight()).toBe(
      !initialWindProfileRequestUnlocked()
    );
  });

  it("syncs rows while preserving stable ids for unchanged levels", () => {
    const initial = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    const synced = syncWindProfileRows(initial, [
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
    ]);
    expect(synced[0]!.id).toBe(initial[0]!.id);
    expect(synced).toHaveLength(2);
    expect(synced[1]!.id).not.toBe(initial[0]!.id);
  });

  it("assigns a new id when a synced level changes any field", () => {
    const initial = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    const changedSpeed = syncWindProfileRows(initial, [
      { altitudeFt: 3000, directionDeg: 270, speedKt: 25 },
    ]);
    expect(changedSpeed[0]!.id).not.toBe(initial[0]!.id);
    const changedDirection = syncWindProfileRows(initial, [
      { altitudeFt: 3000, directionDeg: 180, speedKt: 10 },
    ]);
    expect(changedDirection[0]!.id).not.toBe(initial[0]!.id);
    const changedAltitude = syncWindProfileRows(initial, [
      { altitudeFt: 4000, directionDeg: 270, speedKt: 10 },
    ]);
    expect(changedAltitude[0]!.id).not.toBe(initial[0]!.id);
  });

  it("keeps distinct ids when two previous rows share the same level", () => {
    const initial = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    const synced = syncWindProfileRows(initial, [
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    expect(synced[0]!.id).toBe(initial[0]!.id);
    expect(synced[1]!.id).toBe(initial[1]!.id);
    expect(synced[0]!.id).not.toBe(synced[1]!.id);
  });

  it("reuses the matching row when only later rows change", () => {
    const initial = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
    ]);
    const synced = syncWindProfileRows(initial, [
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 10000, directionDeg: 240, speedKt: 55 },
    ]);
    expect(synced[0]!.id).toBe(initial[0]!.id);
    expect(synced[1]!.id).not.toBe(initial[1]!.id);
  });

  it("sorts rows by altitude on applySortedWindProfileLevelsToRows", () => {
    const rows = rowsFromWindProfileLevels([
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    const merged = applySortedWindProfileLevelsToRows(rows);
    expect(merged.map((row) => row.level.altitudeFt)).toEqual([3000, 10000]);
    expect(merged[0]!.id).toBe(rows[1]!.id);
    expect(merged[1]!.id).toBe(rows[0]!.id);
  });

  it("reconciles editor row id when the row still exists", () => {
    expect(reconcileWindProfileEditorRowId(null, new Set(["wx-row-1"]))).toBe(
      null
    );
    expect(
      reconcileWindProfileEditorRowId("wx-row-1", new Set(["wx-row-1"]))
    ).toBe("wx-row-1");
    expect(
      reconcileWindProfileEditorRowId("wx-row-1", new Set(["wx-row-2"]))
    ).toBe(null);
  });

  it("returns null for a closed editor without consulting row ids", () => {
    const rowIds = {
      has: (rowId: string): boolean => {
        if (typeof rowId !== "string") {
          throw new Error("row id lookup requires a string");
        }
        return rowId === "wx-row-1";
      },
    } as unknown as ReadonlySet<string>;
    expect(reconcileWindProfileEditorRowId(null, rowIds)).toBe(null);
  });

  it("collects sibling altitudes excluding the edited row", () => {
    const rows = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
    ]);
    expect(siblingAltitudesForRow(rows, rows[1]!.id)).toEqual([3000]);
    expect(siblingAltitudesForRow(rows, rows[0]!.id)).toEqual([10000]);
    expect(siblingAltitudesForRow(rows, null)).toEqual([3000, 10000]);
  });

  it("blocks edit when locked or editor open", () => {
    expect(canStartWindProfileEdit(false, null)).toBe(true);
    expect(canStartWindProfileEdit(true, null)).toBe(false);
    expect(canStartWindProfileEdit(false, "wx-row-1")).toBe(false);
    expect(canStartWindProfileEdit(true, "wx-row-1")).toBe(false);
  });

  it("applies poll only when unlocked, alive, and editor closed", () => {
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: false,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(true);
    expect(
      shouldApplyWindProfilePollResult({
        alive: false,
        aborted: false,
        locked: false,
        editorOpen: false,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: true,
        locked: false,
        editorOpen: false,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: true,
        editorOpen: false,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: true,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: false,
        unapplied: true,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: false,
        unapplied: false,
        startedGeneration: 1,
        currentGeneration: 2,
      })
    ).toBe(false);
  });

  it("increments list generation", () => {
    expect(nextWindProfileListGeneration(2)).toBe(3);
  });

  it("acquires request lock once", () => {
    const lockRef = { current: initialWindProfileRequestUnlocked() };
    expect(tryAcquireWindProfileRequestLock(lockRef)).toBe(true);
    expect(lockRef.current).toBe(true);
    expect(tryAcquireWindProfileRequestLock(lockRef)).toBe(false);
  });

  it("commits mutation results only while mounted", () => {
    expect(shouldCommitWindProfileMutationResult(true)).toBe(true);
    expect(shouldCommitWindProfileMutationResult(false)).toBe(false);
  });

  it("ignores mount load when the panel is inactive", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMountLoad(
      { alive: false, aborted: false },
      {
        ok: true,
        data: {
          levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }],
        },
      },
      { onSuccess, onError, onSettled }
    );
    runWindProfileMountLoad(
      { alive: true, aborted: true },
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("reports mount success and settles when active", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    const levels = [{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }];
    runWindProfileMountLoad(
      { alive: true, aborted: false },
      { ok: true, data: { levels } },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).toHaveBeenCalledWith(levels);
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("reports mount errors and settles when active", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMountLoad(
      { alive: true, aborted: false },
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("HTTP 500");
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("settles mount load without an error message when aborted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMountLoad(
      { alive: true, aborted: false },
      { ok: false, kind: "aborted", message: "Request aborted" },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("ignores mutation completion when the panel is unmounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMutationCompletion(
      false,
      {
        ok: true,
        data: {
          levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }],
        },
      },
      { onSuccess, onError, onSettled }
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("settles then applies mutation success while mounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    const levels = [{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }];
    runWindProfileMutationCompletion(
      true,
      { ok: true, data: { levels } },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(levels);
    expect(onError).not.toHaveBeenCalled();
  });

  it("settles then reports mutation errors while mounted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMutationCompletion(
      true,
      { ok: false, kind: "http-error", message: "HTTP 500" },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("HTTP 500");
  });

  it("settles mutation completion without an error message when aborted", () => {
    const onSuccess = jest.fn();
    const onError = jest.fn();
    const onSettled = jest.fn();
    runWindProfileMutationCompletion(
      true,
      { ok: false, kind: "aborted", message: "Request aborted" },
      { onSuccess, onError, onSettled }
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
