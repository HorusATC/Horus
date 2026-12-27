import {
  applySortedWindProfileLevelsToRows,
  canStartWindProfileEdit,
  nextWindProfileListGeneration,
  reconcileWindProfileEditorRowId,
  rowsFromWindProfileLevels,
  shouldApplyWindProfilePollResult,
  siblingAltitudesForRow,
  syncWindProfileRows,
  tryAcquireWindProfileRequestLock,
  initialWindProfileRequestUnlocked,
  resetWeatherRowIdCounterForTests,
} from "./windProfileMutation";

describe("windProfileMutation", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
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
  });

  it("sorts rows by altitude on applySortedWindProfileLevelsToRows", () => {
    resetWeatherRowIdCounterForTests();
    const rows = rowsFromWindProfileLevels([
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
    ]);
    resetWeatherRowIdCounterForTests();
    const added = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ]);
    const merged = applySortedWindProfileLevelsToRows([...rows, ...added]);
    expect(merged.map((row) => row.level.altitudeFt)).toEqual([3000, 10000]);
  });

  it("reconciles editor row id when the row still exists", () => {
    expect(
      reconcileWindProfileEditorRowId("wx-row-1", new Set(["wx-row-1"]))
    ).toBe("wx-row-1");
    expect(
      reconcileWindProfileEditorRowId("wx-row-1", new Set(["wx-row-2"]))
    ).toBe(null);
  });

  it("collects sibling altitudes excluding the edited row", () => {
    const rows = rowsFromWindProfileLevels([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
    ]);
    expect(siblingAltitudesForRow(rows, rows[1]!.id)).toEqual([3000]);
  });

  it("blocks edit when locked or editor open", () => {
    expect(canStartWindProfileEdit(false, null)).toBe(true);
    expect(canStartWindProfileEdit(true, null)).toBe(false);
    expect(canStartWindProfileEdit(false, "wx-row-1")).toBe(false);
  });

  it("applies poll only when unlocked, alive, and editor closed", () => {
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: false,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(true);
    expect(
      shouldApplyWindProfilePollResult({
        alive: true,
        aborted: false,
        locked: false,
        editorOpen: true,
        startedGeneration: 1,
        currentGeneration: 1,
      })
    ).toBe(false);
  });

  it("increments list generation", () => {
    expect(nextWindProfileListGeneration(2)).toBe(3);
  });

  it("acquires request lock once", () => {
    const lockRef = { current: initialWindProfileRequestUnlocked() };
    expect(tryAcquireWindProfileRequestLock(lockRef)).toBe(true);
    expect(tryAcquireWindProfileRequestLock(lockRef)).toBe(false);
  });
});
