# シナリオ段階スポーン API（`spawnTime` + `GET /api/scenario/scheduled`）— ロードマップ 5-4 Backend（spec-54）

## メタデータ

- **Status**: Done（Backend） / Frontend pending
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、[spec/20260315-scenario-load-api](../20260315-scenario-load-api/spec.md)（`spawnTime` 予約）、[spec/20261206-session-recording](../20261206-session-recording/spec.md)（シミュレーション時計）
- **リポジトリ配置**: `spec/20261220-scheduled-scenario-spawn-api/spec.md`
- **前提 main**: `0cfc36c7e10ca31882be6a11fb90b82bb69da7c4`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Frontend UI・`backendRewrites.mjs`・`utility/api/scenario.ts`・`public/samples/*` は触らない。

## 概要

シナリオ JSON の既存 `spawnTime` を有効化し、シミュレーション開始からの秒数で航空機を段階スポーンする。`POST /api/scenario/load` は後方互換の件数に `spawnedCount` / `scheduledCount` を加算し、保留一覧は `GET /api/scenario/scheduled` で読む。

## 背景・課題

### 現状

- `SpawnWithFlightPlanDto.spawnTime` は予約済みだが load では無視され、全機即時スポーンだった。
- 訓練で到着機を時間差投入するには、手動スポーンか複数シナリオが必要だった。

### 課題（Problem Statement）

- 難易度・交通量の時間プロファイルを 1 つのシナリオ JSON で表現できない。
- 保留中スポーンの残り秒を API から観察できない。

### なぜ今か（Motivation）

5-2/5-3 のセッション時計が揃い、tick 直前にスポーンすれば記録の `simTime` と一致させられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: 既存 `spawnTime` を再利用。`null`/`0` = 即時、`1..86400` = 遅延。`@Min(0)`/`@Max(86400)` と eager 400。`spawn-with-flightplan` では引き続き無視（範囲外のみ Bean Validation）。
2. **D2**: load 応答に `spawnedCount` / `scheduledCount` を加算。`aircraftCount` = 受理合計（即時+保留）。全機遅延も可。`initialPosition == null` は警告スキップのまま。
3. **D3**: `GET /api/scenario/scheduled` → `ScheduledSpawnsResponseDto`（`simTimeSeconds` / `scheduledCount` / `scheduled`）。
4. **D4**: `SessionRecorder.currentSimTimeSeconds()`。`ScenarioSpawnScheduler` が `clearAndSchedule` と `releaseDueSpawns` を同一ロックで同期。tick は `nextStep` の直前に due を放出。衝突・予期せぬ例外は warn してスキップ。
5. **D5**: OpenAPI・生成型・README・本 spec・段階サンプル・ユニット/統合テスト。

### 検討した他案（Alternatives Considered）

- **別フィールド `delaySeconds`**: 既存予約を捨てるため不採用（D1）。
- **壁時計スケジュール**: 速度倍率とずれるため不採用（sim 秒 = 1 tick）。

### トレードオフ（Trade-offs）

- **メリット**: 既存 JSON 互換のまま段階交通を表現できる。
- **デメリット**: スポーン瞬間のコールサイン衝突はスキップ（tick を落とさない）。

---

## 完了条件（Success Criteria）

- [x] `spawnTime` 契約と eager 400（空域・保留キュー非破壊）
- [x] load 応答の `spawnedCount` / `scheduledCount`
- [x] `GET /api/scenario/scheduled` と countdown
- [x] tick 駆動スポーン・pause 保持・衝突スキップ・depart 遅延適用
- [x] OpenAPI / 生成型 / README / サンプル / テスト

---

## 影響範囲

- **Backend**: `ScenarioController`、`ScenarioSpawnScheduler`、`SimulationTickScheduler`、`SessionRecorder`、DTO、README、`openapi.json`、テスト、`docs/test-data/scenario-load-staggered.json`
- **Frontend**: `types/api.generated.ts` のみ
- **触れない**: Frontend UI / BFF / `scenario.ts` / 既存サンプル

---

## 検証

- [x] `cd Backend && ./gradlew test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate` / `npm run api:check`
- [x] `python3 .github/scripts/check_pr_body.py --diff`
