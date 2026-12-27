import {
  errorStatus,
  formatSetupStatus,
  infoStatus,
  infoStatusLines,
} from "./setupStatus";

describe("setupStatus", () => {
  it("keeps a status as a key and interpolates at format time", () => {
    const status = infoStatus("fps.status.loadedHanedaTemplate", { count: 28 });
    expect(status).toEqual({
      error: false,
      lines: [{ key: "fps.status.loadedHanedaTemplate", vars: { count: 28 } }],
    });
    expect(formatSetupStatus("ja", status)).toBe(
      "Haneda テンプレートを読み込みました（28 機）"
    );
    expect(formatSetupStatus("en", status)).toBe(
      "Loaded Haneda template (28 aircraft)"
    );
  });

  it("formats a key without vars", () => {
    const status = infoStatus("fps.status.exported");
    expect(status.lines).toEqual([{ key: "fps.status.exported" }]);
    expect(status.lines[0]).not.toHaveProperty("vars");
    expect(formatSetupStatus("ja", status)).toBe("JSON に書き出しました");
    expect(formatSetupStatus("en", status)).toBe("Exported to JSON");
  });

  it("marks error statuses and leaves raw details untranslated", () => {
    const status = errorStatus("fps.status.errorDetail", {
      detail: "HTTP 500",
    });
    expect(status.error).toBe(true);
    expect(formatSetupStatus("ja", status)).toBe("エラー: HTTP 500");
    expect(formatSetupStatus("en", status)).toBe("Error: HTTP 500");
  });

  it("joins multiple lines and nested issue messages", () => {
    const status = errorStatus("fps.status.cannotStart", {
      issues: [
        { key: "fps.validate.emptyRoute", vars: { callsigns: "JAL101" } },
        {
          key: "fps.validate.invalidSpawnTime",
          vars: { callsigns: "ANA2", max: 86400 },
        },
      ],
    });
    expect(formatSetupStatus("ja", status)).toBe(
      "エラー: シミュレーションを開始できません。\n経路が空です: JAL101\nspawnTime が不正です: ANA2（0..86400 の整数）"
    );
    expect(formatSetupStatus("en", status)).toBe(
      "Error: Cannot start simulation.\nEmpty route: JAL101\nInvalid spawnTime: ANA2 (integer 0..86400)"
    );
  });

  it("formats infoStatusLines in order", () => {
    const status = infoStatusLines([
      {
        key: "fps.status.loadedPartialSuggested",
        vars: { count: 28, success: 26, total: 27 },
      },
      { key: "fps.status.noSuggestionFor", vars: { pairs: "RJBB→RJAA" } },
    ]);
    expect(status.error).toBe(false);
    expect(formatSetupStatus("ja", status)).toBe(
      "28 機を読み込み、O/D 27 組のうち 26 組に経路を提案しました\n提案なし: RJBB→RJAA"
    );
    expect(formatSetupStatus("en", status)).toBe(
      "Loaded 28 aircraft, suggested routes for 26/27 O/D pairs\nNo suggestion for: RJBB→RJAA"
    );
  });

  it("retranslates a nested detail message and keeps a raw English detail", () => {
    const nested = errorStatus("fps.status.placedSuggestFailed", {
      callsign: "JAL999",
      origin: "RJTT",
      detail: { key: "fps.status.noRouteFoundDetail" },
    });
    expect(formatSetupStatus("ja", nested)).toBe(
      "JAL999 を RJTT に配置しました。経路を提案できませんでした: 経路が見つかりません"
    );
    expect(formatSetupStatus("en", nested)).toBe(
      "Placed JAL999 at RJTT. Route suggestion failed: no route found"
    );

    const raw = errorStatus("fps.status.placedSuggestFailed", {
      callsign: "JAL999",
      origin: "RJTT",
      detail: "HTTP 503",
    });
    expect(formatSetupStatus("ja", raw)).toContain("HTTP 503");
    expect(formatSetupStatus("en", raw)).toContain("HTTP 503");
  });
});
