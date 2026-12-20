# 動的 ETA 計算 API（位置ポーリング）— Issue `#43` / spec-67

## メタデータ

- **Status**: Accepted
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: Issue [#43](https://github.com/HorusATC/Horus/issues/43)、ロードマップ [spec/spec.md](../spec.md) 2-3（データブロック ETA）、[spec/20260315-scenario-load-api/spec.md](../20260315-scenario-load-api/spec.md)（スポーン時 `DEFAULT_SIMULATION_ETA`）
- **リポジトリ配置**: `spec/20261220-dynamic-eta-api/spec.md`
- **前提 main**: `d7c85913`（Hold EFC UI マージ後）
- **スロット**: Backend + docs/spec のみ。`Frontend/**` は触らない（既存の `eta` ポーリングと `formatEtaToUtcHhMm` をそのまま利用）。

## 概要

位置 API の `AircraftLocationDto.eta` はスポーン時の固定プレースホルダ（`DEFAULT_SIMULATION_ETA` = `2024-12-13T14:30:00Z`）のままだった。フライトプラン残距離と対地速度から、シミュレーション時刻基準の動的 ETA をポーリングごとに再計算して返す。API 形は不変（必須 ISO-8601 UTC `String`）。

## 背景・課題

### 現状（main `d7c85913`）

- `CreateAircraftService` / `ScenarioController` / `FlightPlanController` は生成時に `DEFAULT_SIMULATION_ETA` を格納する。
- `GetAllAircraftLocationsWithRiskUseCase` は `commercial.getEta()` をそのまま DTO に載せる。
- Frontend は `eta` を UTC `HH:mm` に整形してデータブロックへ出す。

### 課題（Problem Statement）

- 表示 ETA がシミュレーション進行・経路・速度と無関係。
- 2×/4× 速度や一時停止と連動しない。

### なぜ今か（Motivation）

セッション記録（`SessionRecorder.startedAtUtc` + `simTimeSeconds`）が揃い、決定論的なシミュレーション時刻が取れる。Frontend 変更なしで Backend だけで意味のある ETA にできる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5 すべて確定

1. **D1 シミュレーション時刻**: セッション中は `startedAtUtc.plusMillis(Math.round(simTimeSeconds * 1000.0))`。セッション開始瞬時が無いときだけ `Clock` / `Instant.now(clock)` にフォールバック。
2. **D2 残距離・対地速度**: 純関数 `EtaCalculator`。`FlightPlan` あり・`currentWaypointIndex < size`・`navigationMode != HOLDING` のとき、現在位置→現 WP + 以降レグの水平海里合計を `GeodeticUtils` で求め、`groundSpeed`（kt）で割る。`groundSpeed < MIN_ETA_GROUND_SPEED_KNOTS`（30.0）または非有限は `Optional.empty()`。結果は秒丸めの ISO-8601 UTC（`Z`）。
3. **D3 ポーリング再計算・非破壊**: `GetAllAircraftLocationsWithRiskUseCase` が毎ポーリングで再計算。empty 時は格納済み `commercial.getEta()`。`AircraftLocationDto.eta` の型・必須性は不変。Frontend 編集なし。
4. **D4 テスト**: `EtaCalculatorTest`（多レグ・単一 WP・速度比例・30 kt 床・HOLDING・無 FP・最終 WP 過ぎ・時刻決定論）とユースケーステスト（動的 ETA / フォールバック）。`./gradlew test` 全通。新規 `@SuppressWarnings` なし。
5. **D5 文書**: 本 spec、`spec/spec.md`、`Backend/README.md`、ルート `README.md`、bot wiki。PR 本文は `check_pr_body.py --diff` 通過。

### 検討した他案（Alternatives Considered）

- **スポーン時・経路変更時だけ更新**: 速度変更や途中経過で古くなる。不採用（D3）。
- **壁時計のみ**: 一時停止・倍速とずれる。不採用（D1）。
- **`eta` を nullable / 別フィールドに**: Frontend 破壊。不採用（D3）。

### トレードオフ（Trade-offs）

- **メリット**: レーダー ETA が経路・速度・sim 時刻に追従。契約不変。
- **デメリット**: 水平距離と現在 GS のみ（風・高度・旋回・速度変化は未モデル）。HOLDING / 低速は格納 ETA に戻る。

---

## 完了条件（Success Criteria）

- [x] `EtaCalculator` + `SessionRecorder.currentSimulationInstant()` + ユースケース配線
- [x] `MIN_ETA_GROUND_SPEED_KNOTS = 30.0`
- [x] 単体・ユースケーステスト
- [x] OpenAPI / Frontend 無変更（`eta` スキーマ不変）
- [x] README / spec / wiki 更新
- [x] `./gradlew test` 全通（805 tests, 0 failures）

---

## 影響範囲

- **Backend**: `EtaCalculator`、`GetAllAircraftLocationsWithRiskUseCase`、`SessionRecorder`、`AtcSimulatorConstants`、`AtcSimulatorDomainConfig`、テスト
- **Docs**: 本 spec、`spec/spec.md`、`Backend/README.md`、`README.md`
- **触らない**: `Frontend/**`、OpenAPI スキーマ変更、スポーン時の格納 ETA 生成ロジック（フォールバック用に残す）

---

## 実装計画

### Phase 1（本 PR）

1. 本 spec（Accepted）
2. `EtaCalculator` + 定数 + `currentSimulationInstant`
3. ユースケースでポーリング再計算
4. テスト・README・ロードマップ更新

---

## 検証

- [x] `EtaCalculatorTest` / `GetAllAircraftLocationsDynamicEtaTest`
- [x] `./gradlew test`（`OpenApiSnapshotTest` / `ApiContractTest` 含む）
- [x] PR 本文ゲート（`check_pr_body.py --diff` OK、PR #197）

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 確定）。将来: Direct-To 目標のみの ETA、風・プロファイル速度、格納 ETA の廃止。

---

## 関連ドキュメント

- Issue [#43](https://github.com/HorusATC/Horus/issues/43)
- [Backend/README.md](../../Backend/README.md)
- [AtcSimulatorConstants.DEFAULT_SIMULATION_ETA](../../Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/shared/constants/AtcSimulatorConstants.java)
