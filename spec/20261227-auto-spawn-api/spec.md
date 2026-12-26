# 定期自動スポーン API（opt-in、既定 OFF）— ロードマップ 5-4 Backend 第1スライス（spec-79 / #67）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、[spec/20261220-scheduled-scenario-spawn-api](../20261220-scheduled-scenario-spawn-api/spec.md)
- **リポジトリ配置**: `spec/20261227-auto-spawn-api/spec.md`
- **前提 main**: `dc501c49`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Frontend UI・難易度プリセット・シナリオ JSON の `autoSpawn` フィールドは触らない。

## 概要

シミュレーション秒間隔でテンプレートから航空機を定期スポーンするオプトイン API を追加する。起動時および `POST /api/scenario/load` 成功後は常に OFF。既存の段階スポーン（`spawnTime`）・全エンドポイント挙動は auto-spawn 未開始時とビット同一。

## 背景・課題

### 現状

- `spawnTime` による段階スポーンはあるが、訓練中に連続して交通量を維持する定期投入がない。

### 課題（Problem Statement）

- 難易度／トラフィック量の自動調整の Backend 土台（#67 第1スライス）が無い。

### なぜ今か（Motivation）

段階スポーンとセッション時計が揃い、同一 tick 経路に定期スポーンを載せるのが自然。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: 既定 OFF。`POST /api/scenario/auto-spawn/start`（interval 5..3600、maxAircraft 1..100、templates 1..20、任意 seed）。検証は load と同型。最初のスポーンは startSimTime+interval。ポーズ中は無し。コールサインは先頭英字＋900..999。上限・枯渇・例外はスキップ計上。
2. **D2**: load は `replacePendingDuringReset` 内で disable+reset。start はポーズ中可。scheduled キューとコールサイン衝突を共有。
3. **D3**: `AutoSpawnScheduler`（application、interfaces 非 import）+ `AutoSpawnController` + DTO。`SimulationTickScheduler` / `ScenarioController` 配線。共有スポーンは `ScenarioAircraftSpawnSupport`（interfaces.api）。シナリオ JSON・UI・プリセットなし。
4. **D4**: `AutoSpawnIntegrationTest` + ユニット（コールサイン／サイクル）。OpenAPI・ApiContract・README。
5. **D5**: 本 spec・Backend README・`spec/spec.md` 変更履歴行のみ（5-4 行は編集しない）。

### 検討した他案（Alternatives Considered）

- **シナリオ JSON の autoSpawn フィールド**: 第1スライス外（D3）。
- **壁時計間隔**: 速度倍率とずれるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存 API 非破壊で定期交通を表現できる。
- **デメリット**: コールサイン枯渇・上限時はスキップ（追いつき無し）。

---

## 完了条件（Success Criteria）

- [x] 既定 OFF・load リセット・start/stop/GET
- [x] tick 駆動・ポーズ保持・間隔は sim 秒・衝突／上限スキップ
- [x] OpenAPI / 生成型 / README / テスト

---

## 影響範囲

- **Backend**: `AutoSpawnScheduler`、`AutoSpawnController`、DTO、`SimulationTickScheduler`、`ScenarioController`、`ScenarioAircraftSpawnSupport`、README、`openapi.json`、テスト
- **Frontend**: `types/api.generated.ts` のみ
- **触れない**: Frontend UI / PR #208 対象パス / `spec/spec.md` の 5-4 行

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm ci && npm run api:generate && npm run api:check && npm run typecheck && npm run lint && npm run knip && npm test`
