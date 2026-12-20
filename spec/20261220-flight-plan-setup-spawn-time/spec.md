# Flight Plan Setup `spawnTime` 編集 — ロードマップ 5-4 Completion（spec-56）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Backend [20261220-scheduled-scenario-spawn-api](../20261220-scheduled-scenario-spawn-api/spec.md)、Operator UI [20261220-scheduled-scenario-spawn-ui](../20261220-scheduled-scenario-spawn-ui/spec.md)
- **リポジトリ配置**: `spec/20261220-flight-plan-setup-spawn-time/spec.md`
- **前提 main**: `4bc3fa222b13f321a23504ed969fdfdc4323043d`
- **スロット**: Frontend 中心。`Backend/**`・`Frontend/types/api.generated.ts`・`/operator`・`/controller`・`scheduledSpawnsPanel.tsx`・`Frontend/utility/api/scenario.ts`・既存サンプル JSON・`.github/**`・`docker-compose.yml` は触らない。

## 概要

Flight Plan Setup で機体ごとの `spawnTime`（シミュレーション開始からの秒）を編集できるようにする。表バッジ・即時/予約要約・Import/Export round-trip を揃え、段階サンプル `tokyo-staggered-arrival.json` を Setup 上で確認・調整できる。

## 背景・課題

### 現状

- Backend と Operator の段階スポーン可視化は完了済み。
- Flight Plan Setup は `spawnTime` を表示・編集できず、JSON 手編集が必要だった。

### 課題（Problem Statement）

- 訓練シナリオの遅延スポーンを Setup UI から調整できない。
- 不正な `spawnTime` を Start 前に Setup 側で拒否する経路が薄い。

### なぜ今か（Motivation）

5-4 の残りが Setup 編集のみ。Operator / Backend 契約（`0`/`null`/省略 = 即時、`1..86400` = 遅延）に揃える。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `numericFieldRules.spawnTimeSeconds`（integer `0..MAX_SPAWN_TIME_SECONDS`、step なし）。`NumericTextInput` のみ（`type="number"` 禁止）。上限は `utility/api/scenario.ts` から import。
2. **D2**: `SpawnTimeEditor`（経路編集と開始状態の間）。Aircraft 表バッジ（`IMMEDIATE` / `formatSimTime`）。予約機があるときだけ `N immediate · M scheduled`。純関数は `scenarioPageUtils`。
3. **D3**: Import / 編集 / Export / 再 Import で `spawnTime` を保持。経路・位置編集でも消さない。
4. **D4**: 単体・コンポーネント・round-trip テスト。utility 変更行の変異 Survived/NoCoverage = 0。Stryker disable 禁止。1440×900 スクショ。
5. **D5**: README / 本 spec / roadmap 5-4 ✅ / bot wiki。

### 検討した他案（Alternatives Considered）

- **`type="number"`**: スピン・ロケール・空欄の 0 化を避けるため不採用（既存 NumericTextInput 方針）。
- **即時を常に `null` へ正規化**: Export の驚きを避けるため、格納表現はそのまま（編集で入れた `0` は `0`）。

### トレードオフ（Trade-offs）

- **メリット**: Setup だけで段階シナリオを組み立てられる。
- **デメリット**: Operator パネルや Backend は本 PR では触らない（既存契約に追随）。

---

## 完了条件（Success Criteria）

- [x] `spawnTimeSeconds` ルール + `SpawnTimeEditor` + 表バッジ + 要約
- [x] `validateScenarioForStart` が不正 `spawnTime` を拒否
- [x] tokyo-staggered round-trip テスト
- [x] テスト / mutation 0 / Frontend ゲート
- [x] README / roadmap / 本 spec / wiki

---

## 影響範囲

- **Frontend**: `numericFieldRules.ts`、`scenarioPageUtils.ts`、`SpawnTimeEditor.tsx`、`AircraftTable.tsx`、`flight-plan-setup/page.tsx`、`index.ts`、テスト、README
- **spec**: 本ファイル、`spec/spec.md` 5-4 行
- **触れない**: Backend、生成型、`scenario.ts`、Operator/Controller、scheduledSpawnsPanel、既存サンプル JSON、`.github`、`docker-compose.yml`

---

## 検証

- [x] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed`（utility 変更行 Survived/NoCoverage = 0、Stryker disable なし）
- [x] `python3 .github/scripts/check_pr_body.py --diff`
- [x] `node scripts/check-doc-facts.mjs`
- [x] 1440×900 `/flight-plan-setup` スクショ（tokyo-staggered、ANA101 選択）
