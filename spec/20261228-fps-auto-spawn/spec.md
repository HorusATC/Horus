# Flight Plan Setup AUTO SPAWN オーサリング（Frontend）— ロードマップ 5-4（spec-135 / fps-auto-spawn）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Operator AUTO SPAWN [20261227-auto-spawn-operator-ui](../20261227-auto-spawn-operator-ui/spec.md) / 難易度 [20261227-auto-spawn-difficulty-presets](../20261227-auto-spawn-difficulty-presets/spec.md) / 加重 [20261227-weighted-traffic-mix-ui](../20261227-weighted-traffic-mix-ui/spec.md)、シナリオ `autoSpawn` [20261227-scenario-auto-spawn-block](../20261227-scenario-auto-spawn-block/spec.md)、FPS 気象オーサリング [20261227-fps-weather-authoring](../20261227-fps-weather-authoring/spec.md)（UI 形の鏡）
- **リポジトリ配置**: `spec/20261228-fps-auto-spawn/spec.md`
- **前提 main**: `4357f71cf6a170b1f8cc00f3e3d6160fd84505d7`
- **スロット**: Frontend のみ。Backend / OpenAPI / `api.generated.ts` 非変更。

## 概要

Flight Plan Setup（`/flight-plan-setup`）に AUTO SPAWN セクションを追加し、`scenario.autoSpawn`（難易度・間隔・上限・テンプレートセット・加重・任意 seed）を GUI で編集できるようにする。手書き JSON なしで難易度付きシナリオを共有できる。

## 背景・課題

### 現状

- Operator パネルで auto spawn（難易度プリセット・加重・テンプレートセット）は完成している。
- シナリオ開始時に auto spawn を ON にするには、手書きの `autoSpawn` ブロックが必要。

### 課題（Problem Statement）

- 教官が難易度付きシナリオをファイルとして共有するには JSON 手書きが必要。

### なぜ今か（Motivation）

Backend の `autoSpawn` 契約と Import 検証・Operator UI が揃っている。FPS 気象オーサリングと同型で Frontend だけ閉じられる。

---

## 方針

### 決定方針（Decision）

1. **Data（D1）**: Backend / OpenAPI 非変更。セクションは `scenario.autoSpawn`（`intervalSeconds` / `maxAircraft` / `templates` / 任意 `seed` / 任意 `templateWeights`）を編集する。テンプレートは既存 `templatesForAutoSpawnSet`。オフで `autoSpawn` キー削除。
2. **UI（D2）**: WEATHER の下に AUTO SPAWN。有効化チェック、DIFFICULTY / INTERVAL / MAX AIRCRAFT / TEMPLATE SET / WEIGHT / 任意 SEED（`NumericTextInput`）。難易度と interval/cap の連動は Operator と同じ。`fps.autoSpawn.*`（ja/en）。ATC 用語は英語のまま。
3. **Edge（D3）**: 未知テンプレートや option 外の interval/cap は CUSTOM 表示で byte-for-byte 保持（unless the instructor changes that field）。空 seed 省略、不正 seed はインラインエラー。全 1 加重は `templateWeights` 省略。
4. **Tests（D4）**: draft / component / page の Jest。変更行 mutation。
5. **Docs（D5）**: 本 spec・`spec/spec.md`・README・`/help` 一文。

### 検討した他案（Alternatives Considered）

- **Operator パネル流用**: FPS のシナリオ編集モデルと合わず、並行 PR と衝突する。
- **type="number"**: リポジトリ方針で禁止。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ JSON を触らずに auto spawn 付き訓練を組み立てられる。
- **デメリット**: 未知テンプレートは読取専用表示（既知セットへ切替で編集再開）。

### 非目標（Non-goals）

- Backend / OpenAPI 変更、Operator パネル改修、session ユーティリティ変更

---

## 完了条件（Success Criteria）

- [x] AUTO SPAWN の有効化・難易度・間隔・上限・テンプレート・加重・seed
- [x] autoSpawn 無しは byte-for-byte、オフでキー削除、import 保持
- [x] Jest（editor / draft / page）と mutation CI
- [x] Frontend format/lint/typecheck/knip/test/build、Backend `./gradlew test`
- [x] 1440×900 スクリーンショット（HARD・mixed・weight≠1）

---

## 影響範囲

- **Frontend**: `flight-plan-setup/page.tsx`、`AutoSpawnEditor.tsx`、`scenarioAutoSpawnDraft.ts`、`messages.ts`、テスト
- **spec / README**: 本ファイル、`spec/spec.md`、`README.md`、`Frontend/README.md`
- **触れない**: Backend、OpenAPI、Operator session コンポーネント、`autoSpawnPanel.tsx`

---

## 検証

- [x] `cd Frontend && npm run format:check && npm run lint && npm run typecheck && npm run knip && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] `npm run test:mutation:changed -- --base origin/main`
- [x] スクリーンショット目視
