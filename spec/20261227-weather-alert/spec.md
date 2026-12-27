# 気象セル進入アラート（Backend）— ロードマップ 6-3（spec-91 / weather-alert）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、気象セル API [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）、MSAW [20261122-msaw](../20261122-msaw/spec.md)
- **リポジトリ配置**: `spec/20261227-weather-alert/spec.md`
- **前提 main**: `c01a695c692a64ce9e0353e053585bcd7a8b0bc0`
- **スロット**: Backend 中心。`AircraftLocationDto.weatherAlert` は加算のみ。Frontend は生成型と `location.ts` の field partition のみ。

## 概要

シナリオ気象セルに機体がいる、または現在の対地トラックと垂直速度の直線予測で 120 秒以内に入るとき、既存の位置応答へ任意の `weatherAlert` を載せる。MSAW と同型の検出→DTO 写像。セルのないシナリオは JSON バイト互換。

## 背景・課題

### 現状

- `weather.cells` と `GET /api/scenario/weather`（spec-86）およびレーダー描画（spec-87/90）はあるが、位置 API にセル進入警報はない。
- MSAW は `MsawDetector` → `AircraftLocationDto.msawAlert`（常時キー、未警報は `null`）。

### 課題（Problem Statement）

- 訓練でセル侵入・直前進入を位置ポールから読めない。
- 0.5 NM 級の細いセルを粗い単点予測だと飛び越す。

### なぜ今か（Motivation）

セルの保存・描画が揃った。運動・MSAW・コンフリクトを壊さず、位置 DTO に加算するのが次の安全スライス。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 DTO**: 任意 `weatherAlert: { intensity: MODERATE|HEAVY|EXTREME, trigger: INSIDE|PREDICTED }` を `AircraftLocationDto` の**最終**成分として追加。レコードの `@JsonInclude(NON_EMPTY)` を継承し、`null` 時はキー省略。ネスト `WeatherAlertDto` は `@Schema(requiredMode=REQUIRED)` と `allowableValues` のみ（description なし）。OpenAPI / 生成型は加算のみ。Frontend は `weatherAlert: "polledDeferred"`。
2. **D2 幾何**: `INSIDE` = 水平距離 ≤ `radiusNm + 0.001` NM かつ `base ≤ altitude ≤ top`（欠如 base=0 / top=60000、両端 inclusive、`base==top` 可）。`PREDICTED` = 現在対地トラックと垂直速度の直線を 0..120 s（検出器固定定数。MSAW カタログの 45 s ではない）で掃き、円と高度帯に**同時**進入。細いセルは局所平面の解析解（または保証付き細かいサンプリング）。`INSIDE` が `PREDICTED` より優先。
3. **D3 強度・重なり**: `LIGHT` は警報しない。重なりは `INSIDE` → 高強度 → 早い進入時刻 → 低いシナリオ索引。
4. **D4 非干渉**: セッション記録なし。機体運動・MSAW・コンフリクト・既存フィールド不変。セルなし／非該当機は location JSON が現状とバイト同一。Frontend「気象セル」トグルはアラートに影響しない（表示レイヤーのみ）。
5. **D5 配線・検証**: `WeatherAlertDetector` + `WeatherCellProvider.currentCells()`。境界・高度・細いセル・120 s 内外・昇降・重なり・LIGHT・キー省略 JSON・シナリオ load 後の `/api/aircraft/location/all`（または既存 location 経路）統合。OpenAPI 再生成。

### 検討した他案（Alternatives Considered）

- **msawAlert と同型の ALWAYS + null**: バイト互換（D4）のため NON_EMPTY 省略を採用。
- **単点 120 s 先だけ**: 0.5 NM セル取りこぼしのため解析掃引を採用。

### トレードオフ（Trade-offs）

- **メリット**: 位置ポールだけで進入警報。既存クライアントはキー欠落で無視可能。
- **デメリット**: 直線予測のみ（旋回・加減速なし）。トグルは描画専用のまま。

### 非目標（Non-goals）

- セッション記録、機体運動への気象影響、Frontend バナー／表示、リアルタイム気象フィード

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] 単体: 半径／epsilon、高度境界・base==top、欠如 base/top、細いセル中間進入、120 s 内外、昇降、重なり優先、LIGHT 無視、セルなしでキー省略
- [x] 統合: シナリオ load（cells）後の location 応答
- [x] OpenAPI / 生成型 / `location.ts` partition / README / 本 spec / `spec/spec.md`

---

## 影響範囲

- **Backend**: `WeatherAlertDetector`、Atmosphere VO、`AircraftLocationDto`、`GetAllAircraftLocationsWithRiskUseCase`、`AtcSimulatorDomainConfig`、openapi、テスト、README
- **Frontend**: `location.ts`（`polledDeferred`）、`types/api.generated.ts`
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Backend / Frontend README
- **触れない**: SessionRecorder、MsawDetector、ConflictDetector、運動・風、気象トグル UI

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
