# Test reliability（壁時計依存 Backend 統合テストの決定化 + /help スクリーンショット tooling）— spec-114

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: 背景 tick 隔離 [20261227-deflake-tick-scheduler-tests](../20261227-deflake-tick-scheduler-tests/spec.md)（spec-101）、/help 画像 [20261227-help-screenshots](../20261227-help-screenshots/spec.md)（spec-113 / #243）
- **リポジトリ配置**: `spec/20261227-test-reliability/spec.md`
- **前提 main**: `3c7ed28766a2e7de824f2027e748a53c02f16885`
- **スロット**: Backend テスト決定化 + Frontend `/help` tooling 小掃除 + docs。本番 API・OpenAPI 非変更。`japan-outline` / `RoutePreviewMap` は他レーン。

## 概要

壁時計待ちに依存する Backend 統合テストを手動 `tick()` / 背景スケジューラ隔離で決定化し、PR #243 レビュー残りの `/help` スクリーンショット tooling を整理する。本番挙動は変えない。

## 背景・課題

### 現状

- `AutoSpawnIntegrationTest` / `ScheduledScenarioSpawnIntegrationTest` / `ScenarioAutoSpawnLoadIntegrationTest` は spec-101 で手動 `tick()` + `BackgroundSimulationTickIsolation` 済み。
- `SimulationSpeedIntegrationTest.minimalScenario_aircraftMovesAt4x` は `Thread.sleep(1300)` で壁時計上の機体移動を断言しており、同じパターンのフレーク源が残る。
- `/help` キャプチャ script に重複の `operator-panel.webp` と残骸 `_probe.webp` 名が残る。`helpScreenshot()` は locale ペアでも常に `ja` 側寸法を使う。`HelpScreenshot.width` / `height`（ピクセル）はテスト以外未使用。

### 課題（Problem Statement）

- 残存する `Thread.sleep` ベースのシミュ IT が壁時計依存で間欠失敗しうる。
- `/help` tooling のレビュー nit が未解消。

### なぜ今か（Motivation）

- spec-101 の続きとして、grep で見つかる同パターンを閉じる。
- #243 マージ直後の tooling 掃除を同 PR で片付ける。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 本番非変更**: 本番挙動・OpenAPI は変えない。既存の `SimulationTickScheduler.tick()` / `BackgroundSimulationTickIsolation` をテストから使う。必要なら加算的な seam のみ（本 PR では不要）。
2. **D2 sleep 排除**: `SimulationSpeedIntegrationTest` の壁時計 sleep を、背景スケジューラ隔離 + 手動 `tick()` 駆動に置換。固定 sleep を断言に使わない。
3. **D3 決定性の証明**: 対象クラスをそれぞれ 20 回以上連続実行し、PR 本文と wiki に pass 数・前後 runtime を記録する。
4. **D4 /help tooling**: `capture-help-screenshots.mjs` から重複 `operator-panel.webp` と `_probe.webp` を削除。`HelpScreenshot` から未使用のピクセル `width`/`height` を外し、locale ペアは各ロケールファイルの寸法を使う。画像の再生成は不要ならしない。
5. **D5 docs**: 本子 spec、`spec/spec.md` 行、関連 README。`japan-outline` / `RoutePreviewMap` 等は触らない。

### 検討した他案（Alternatives Considered）

- **本番でテスト時のみスケジューラ無効**: `src/main` 変更が必要で D1 に反する。
- **断言の緩和・リトライ・Awaitility 新規導入**: フレークを隠すだけで D2 に反する。
- **画像再生成**: D4 で不要ならしない。

### トレードオフ（Trade-offs）

- **メリット**: 壁時計非依存。`/help` 寸法が locale と一致。
- **デメリット / 受容する制約**: 速度 IT は「壁時間で進む」ことではなく「tick で位置が進む」こと＋ API の `tickIntervalWallMs` を検証する形になる（乗数→壁間隔は既存 PUT/GET テストが担保）。

---

## 完了条件（Success Criteria）

- [x] `SimulationSpeedIntegrationTest` に `Thread.sleep` が無い
- [x] 対象 IT クラスを 20× 連続実行して failures=0
- [x] `./gradlew test` / Frontend `npm test` / `npm run build` が通る
- [x] `/help` tooling nit 解消（画像再生成なし）
- [x] docs（子 spec / `spec/spec.md` / 関連 README）更新
- [x] `Backend/src/main/**` と OpenAPI 差分なし（本番非変更）

---

## 影響範囲

- **Backend テスト**: `SimulationSpeedIntegrationTest`、`ApiContractTest` の raw call 期待数
- **Frontend**: `capture-help-screenshots.mjs`、`helpScreenshots.ts`、`helpGuide.tsx`、関連テスト
- **docs**: 子 spec、`spec/spec.md`、`Backend/README.md`、`Frontend/README.md`
- **非対象**: `Backend/src/main/**`、OpenAPI、`japan-outline.json`、`generate_japan_outline.py`、`JapanOutlineDataTest`、`RoutePreviewMap.tsx`

---

## 実装計画

### Phase 1 — Backend 決定化

1. `SimulationSpeedIntegrationTest` で背景 tick を shutdown+drainし、機体移動断言を手動 `tick()` に置換（PUT 後に再隔離）
2. `ApiContractTest` の raw call 期待を 365→364（HTTP start/pause をやめた分）
3. 対象クラス 20× rerun と全 `./gradlew test`

### Phase 2 — /help tooling

1. capture script の重複・`_probe` 削除
2. `helpScreenshotCssDimensions(src, locale)` を追加し、ピクセル width/height を型から削除
3. Frontend テスト・build

### Phase 3 — docs / PR

1. 本 spec を Done、changelog、README
2. wiki session note、PR 必須節

---

## 検証

- [x] 対象 IT 20× `--rerun-tasks`
- [x] `./gradlew spotlessCheck test`
- [x] `cd Frontend && npm test && npm run build`
- [ ] PR 必須節（CI）

### 証拠（実行時に追記）

- Before（sleep あり）: `SimulationSpeedIntegrationTest` 1 回 `--rerun-tasks` ≈ 35.8 s（コールドコンパイル含む）
- After 20× `--rerun-tasks` failures=0:
  - `AutoSpawnIntegrationTest`: 20/20、avg 9.82 s（min 7.94 / max 14.81）
  - `ScheduledScenarioSpawnIntegrationTest`: 20/20、avg 7.94 s（min 7.61 / max 8.38）
  - `SimulationSpeedIntegrationTest`: 20/20、avg 7.58 s（min 7.42 / max 7.80）
- `./gradlew spotlessCheck test`: tests=1006 failures=0 errors=0 skipped=1 passed=1005
- Frontend: `npm test` 155 suites / 1899 tests pass; `npm run build` OK
- `Backend/src/main/**` / OpenAPI: 差分なし

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 固定）。

---

## 関連ドキュメント

- [20261227-deflake-tick-scheduler-tests](../20261227-deflake-tick-scheduler-tests/spec.md)
- [20261227-help-screenshots](../20261227-help-screenshots/spec.md)
