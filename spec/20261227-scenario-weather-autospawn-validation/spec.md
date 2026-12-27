# parseScenarioJson 任意 `weather` / `autoSpawn` 検証（spec-116）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **親 / 関連**: [spec/20260308-json-export-import](../20260308-json-export-import/spec.md)、[20261220-scenario-initial-position-validation](../20261220-scenario-initial-position-validation/spec.md)（spec-71）、[20261226-scenario-flight-plan-validation](../20261226-scenario-flight-plan-validation/spec.md)（spec-72）、[20261227-scenario-optional-fields-validation](../20261227-scenario-optional-fields-validation/spec.md)（spec-73）、[20261227-scenario-auto-spawn-block](../20261227-scenario-auto-spawn-block/spec.md)、[20261227-wind-profile](../20261227-wind-profile/spec.md)、ロードマップ [spec/spec.md](../spec.md) Phase 1-2
- **リポジトリ配置**: `spec/20261227-scenario-weather-autospawn-validation/spec.md`
- **スロット**: Frontend のみ（`utility/api/scenario.ts`・テスト・文書）。`Backend/**`・OpenAPI・`utility/api/weather.ts` は触らない。

## 概要

シナリオ JSON のインポート（`parseScenarioJson` / `scenarioFromUnknown`）で、任意トップレベル `weather`（cells / windProfile）と `autoSpawn`（interval・cap・templates・seed・templateWeights）を、Backend `WeatherRequestSupport` / DTO と `AutoSpawnRequestSupport` / `AutoSpawnStartRequestDto` の制約に合わせて検証する。不正ブロックを Import 時点で拒否し、`POST /api/scenario/load` まで到達させない。

## 背景・課題

### 現状（変更前）

- `assertScenarioJson` は aircraft / initialPosition / flightPlan / spawnTime / depart / procedureRefs / atis を検証するが、`weather` と `autoSpawn` は未検証。
- 不正な気象セル・風プロファイル・加重テンプレートは Import を通過し、load 時の HTTP 400 で初めて失敗する。

### 課題（Problem Statement）

- Top の JSON アップロードと Flight Plan Setup Import が、Backend が拒否する `weather` / `autoSpawn` を通してしまう。

### なぜ今か（Motivation）

spec-71〜73 と同型の薄いスライス。Backend 契約とサンプル（`tokyo-weather-scenario.json`）は既に揃っている。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Mirror Backend**: 境界・列挙・順序・件数・加重を Backend と同一（Frontend を厳しくしない）。各ルールは just-valid / just-invalid の組でテストする。
   - `weather`: `cells` 必須配列（最大 20）。各 cell は lat `[-90,90]`・lon `[-180,180]`・`radiusNm` `[0.5,200]`・`intensity` ∈ {LIGHT,MODERATE,HEAVY,EXTREME}・任意 `baseAltitudeFt` / `topAltitudeFt`（null 可）整数 `[0,60000]` かつ両方が非 null なら `base <= top`。任意 `windProfile`（null 可、最大 10）は各 level が `altitudeFt` `[0,60000]`・`directionDeg` `[1,360]`・`speedKt` `[0,99]`（いずれも必須整数）で、高度は厳密昇順。
   - `autoSpawn`: `intervalSeconds` `[5,3600]`・`maxAircraft` `[1,100]`・`templates` 長さ `[1,20]`（各要素は既存 aircraft と同形の flightPlan / initialPosition / 任意 depart・procedureRefs・spawnTime）。任意 `seed`（null 可・int32）。任意 `templateWeights`（null 可）は templates と同長・各要素整数 `[1,10]`。
   - カタログ存在・手続き解決・Jackson スカラー強制は対象外（spec-73 と同じ）。
2. **D2 Absent/null**: `weather` / `autoSpawn` の省略・`null` は追加検査なし。同梱シナリオ JSON（`Frontend/data/*`・`Frontend/public/samples/*`、`tokyo-weather-scenario.json` 含む）は従来どおり `parseScenarioJson` で通る。
3. **D3 Messages**: 既存の field-path 英語診断（例: `Invalid weather.cells[2].radiusNm: ...`）。最初のエラーで throw（現行どおり収集しない）。
4. **D4 Tests**: `Frontend/utility/api/scenario.test.ts` と sibling `scenario.weatherAutoSpawn.test.ts`。Stryker 変更行 Survived/NoCoverage = 0。UI 変更なし。
5. **D5 Docs**: 本 spec・`spec/spec.md`・`Frontend/README.md`・root README・session wiki・PR 本文ゲート。

### 検討した他案（Alternatives Considered）

- **案 A**: Backend のみ — Import UX が改善しないため不採用。
- **案 B**: Zod 等 — 依存追加を避け、既存 helper と同型の手書き検証を採用。

### トレードオフ（Trade-offs）

- **メリット**: load 前に分かりやすい拒否。Backend と境界を揃える。
- **デメリット / 受容する制約**: 手続き・滑走路・空港の実在確認は load 時のまま。

---

## 完了条件（Success Criteria）

- [x] `weather` / `autoSpawn` の形状・型・範囲・順序・件数・加重を拒否／受理（just-valid / just-invalid）
- [x] 省略・`null` は追加検査なし。同梱シナリオが parse / round-trip できる
- [x] Frontend テスト・lint・tsc・build・変異ゲートが緑。Backend / OpenAPI / `weather.ts` 非変更

---

## 影響範囲

- **Frontend**: `utility/api/scenario.ts`、`utility/api/scenario.test.ts`、`utility/api/scenario.weatherAutoSpawn.test.ts`
- **ドキュメント**: 本 spec、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、OpenAPI、`utility/api/weather.ts`、`utility/weather/*`、`weatherCellsPanel`、`app/operator/page.tsx`、公開シグネチャ

---

## 実装計画

### Phase 1（本スライス / spec-116）

- `assertWeather` / `assertAutoSpawn`、配線、Jest、文書、品質ゲート

---

## 検証

- [x] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` / `npm run test:mutation:changed`
- [x] `cd Backend && ./gradlew test`（非変更の回帰）
- [x] 同梱シナリオ・境界値の parse

---

## 関連ドキュメント

- [spec/20260308-json-export-import](../20260308-json-export-import/spec.md)
- [spec/20261227-scenario-optional-fields-validation](../20261227-scenario-optional-fields-validation/spec.md)
- [Frontend/utility/api/scenario.ts](../../Frontend/utility/api/scenario.ts)
- Backend: `WeatherRequestSupport.java`、`WeatherCellDto`、`WindProfileLevelDto`、`AutoSpawnRequestSupport.java`、`AutoSpawnStartRequestDto`
