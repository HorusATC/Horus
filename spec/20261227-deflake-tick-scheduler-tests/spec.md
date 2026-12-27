# De-flake auto-spawn integration tests（background tick scheduler）— spec-101

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: 定期自動スポーン [20261227-auto-spawn-api](../20261227-auto-spawn-api/spec.md)、段階スポーン [20261220-scheduled-scenario-spawn-api](../20261220-scheduled-scenario-spawn-api/spec.md)、シナリオ `autoSpawn` [20261227-scenario-auto-spawn-block](../20261227-scenario-auto-spawn-block/spec.md)
- **リポジトリ配置**: `spec/20261227-deflake-tick-scheduler-tests/spec.md`
- **前提 main**: `33bb6df56f4c2416f6d6e3a029e0bd14de1a86c0`
- **スロット**: Backend テスト＋docs のみ。`Backend/src/main/**` / OpenAPI / Frontend は非変更。

## 概要

手動で `simulationTickScheduler.tick()` を駆動する auto-spawn / 段階スポーン統合テストが、Spring テストコンテキストの背景 `scheduleAtFixedRate` と競合して sim 秒が 1 余分に進むフレークを、テスト側で背景スケジューラを止めて解消する。

## 背景・課題

### 現状

- `SimulationTickScheduler` は `@PostConstruct` で `reschedule()` し、壁時計 1 秒境界ごとに `tick()` する。
- `ScheduledScenarioSpawnIntegrationTest` / `AutoSpawnIntegrationTest` / `ScenarioAutoSpawnLoadIntegrationTest` は `GlobalVariables.isSimulationRunning = true` のあと手動 `tick()` で sim 時刻を進め、厳密な秒数を断言する。
- キャッシュされた Spring コンテキストでは背景スケジュールが生きたままなので、1 秒境界を跨ぐと背景 tick が余分な sim 秒を足す（例: expected 4 got 5）。

### 課題（Problem Statement）

- 手動 tick 前提の統合テストが壁時計依存で間欠失敗する。
- 再現: `isSimulationRunning = true` のあと 1.5 s sleep → 毎回失敗。修正後は pass。

### なぜ今か（Motivation）

- 原因はスコーピングで確定済み。本番コードを変えずテスト隔離だけで閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 テスト側のみ**: 上記 3 クラスの `@BeforeEach` で `isSimulationRunning = false` のあと `simulationTickScheduler.shutdown()`。`@AfterEach` で `reschedule()` し、同一キャッシュコンテキストを使う `SimulationSpeedIntegrationTest` などが背景スケジューラを失わないようにする。
2. **D2 drain**: `shutdown()` 後に `simulationTaskScheduler` へ no-op を submit して完了待ちし、飛行中 tick を排水する。3 クラス共通は `BackgroundSimulationTickIsolation.stopAndDrainInFlightTick`。
3. **D3 本番非変更**: `src/main/**` と `Backend/openapi.json` はバイト同一。Frontend 非変更。
4. **D4 断言維持**: 既存 assertion は変更しない。`@Disabled` / リトライ / sleep 追加 / 新規コメント / lint 抑止なし。
5. **D5 docs**: 本子 spec、`spec/spec.md` に spec-101 と欠落していた spec-100 行、`Backend/README.md` のテスト節に 1 行。

### 検討した他案（Alternatives Considered）

- **本番でテスト時のみスケジューラ無効**: `src/main` 変更が必要で D3 に反する。
- **断言の緩和・リトライ**: フレークを隠すだけで D4 に反する。

### トレードオフ（Trade-offs）

- **メリット**: 壁時計非依存で手動 tick テストが安定。本番挙動不変。
- **デメリット / 受容する制約**: 当該 3 クラスは背景 tick を意図的に止める。他クラスは `@AfterEach` の `reschedule()` に依存。

---

## 完了条件（Success Criteria）

- [x] 3 クラスを `--rerun-tasks` で 20 回連続 0 失敗
- [x] `./gradlew spotlessCheck test` 全パス（期待テスト数は実行時に記録）
- [x] `Backend/src/main/**` と OpenAPI 差分なし
- [x] docs（子 spec / `spec/spec.md` / `Backend/README.md`）更新

---

## 影響範囲

- **Backend テスト**: 3 統合テスト + `BackgroundSimulationTickIsolation`
- **docs**: 子 spec、`spec/spec.md`（changelog + 6-3 / 任意 6-1）、`Backend/README.md` テスト節
- **非対象**: `Backend/src/main/**`、OpenAPI、Frontend

---

## 実装計画

### Phase 1

1. 共有ヘルパーで shutdown + drain
2. 3 クラスの `@BeforeEach` / `@AfterEach` に接続
3. docs 更新と検証

---

## 検証

- [x] 3 クラス 20× rerun
- [x] `./gradlew spotlessCheck test`
- [ ] PR 必須節（CI）

### 証拠（実行時に追記）

- 3 クラス 20× `--rerun-tasks`: failures=0 / 20
- `./gradlew spotlessCheck test`: BUILD SUCCESSFUL。tests=988 failures=0 errors=0 skipped=1（既存 `ConflictReplayFiveArrivalProbeTest`）passed=987。`SimulationSpeedIntegrationTest` 6/6 pass。

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 固定）。
