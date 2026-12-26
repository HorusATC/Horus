# parseScenarioJson `flightPlan` 詳細バリデーション + int32 範囲（spec-72）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-26
- **親 / 関連**: [spec/20260308-json-export-import](../20260308-json-export-import/spec.md) Optional、[20261220-scenario-initial-position-validation](../20261220-scenario-initial-position-validation/spec.md)（spec-71）、ロードマップ [spec/spec.md](../spec.md) Phase 1-2
- **リポジトリ配置**: `spec/20261226-scenario-flight-plan-validation/spec.md`
- **スロット**: Frontend のみ（`utility/api/scenario.ts`・テスト・文書）。`Backend/**` は触らない。

## 概要

シナリオ JSON のインポート（`parseScenarioJson` / `scenarioFromUnknown`）で、各機の `flightPlan` を OpenAPI `FlightPlanDto` に合わせて検証する。あわせて整数フィールドに int32 範囲を課し、spec-71 の `initialPosition` 整数欄（`altitude` / `heading` / `groundSpeed` / `verticalSpeed`）が `3000000000` などを受け入れる穴を塞ぐ。

## 背景・課題

### 現状（変更前）

- `flightPlan` は存在と `callsign` の string 程度のみ。空港・巡航高度/速度・route・重複 callsign は未検証。
- `initialPosition` の整数欄は `Number.isInteger` のみで、JS の安全整数内でも int32 を超える値を通していた。

### 課題（Problem Statement）

- 不正な `flightPlan` や過大な整数が Import を通過し、`POST /api/scenario/load` で初めて 400 になる。
- Backend の `AirportCodeParsing` / 重複 callsign チェックと前端の拒否タイミングが揃っていない。

### なぜ今か（Motivation）

spec-71 の直後に同じ utility へ薄いスライスで足せる。同梱 7 JSON はすでに有効な `flightPlan` を持つ。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Helper**: 純関数 `assertFlightPlan(value, index, callsign?)` を追加し、`assertInitialPosition` の隣で各機へ呼ぶ。`flightPlan` は非 null・非配列 object。`aircraftContext` で `Invalid aircraft[i] (CALLSIGN) flightPlan.<field>: ...` 形式。両 helper が共有する int32 検査を導入する。
2. **D2 Fields**:
   - `callsign`: 非空白 string
   - `departureAirport` / `arrivalAirport`: 必須 string。空白可。非空白なら Backend `AirportIcao.parse` 相当（strip 後ちょうど 4 英字）
   - `cruiseAltitude` / `cruiseSpeed`: 必須・有限・int32 整数
   - `route`: 必須配列。各要素は非 null object、`fix` は非空白 string。任意の `altitude` / `speed` は int32 整数
   - 機体間の重複 callsign を拒否（`ScenarioController.loadScenario` と同じ文言）
   - 対象外: fix 存在確認、`procedureId`、`depart`、`atis`
3. **D3 Scope**: Frontend のみ。公開シグネチャ不変。`Backend/**` ゼロ変更。
4. **D4 Tests**: Jest で形状・欠落・型・非整数・int32・ICAO・waypoint・重複・同梱 7 JSON の round-trip。品質ゲート: `npm test` / `lint` / `tsc --noEmit` / `build` / `test:mutation:changed`（utility 0 Survived / 0 NoCoverage。disable / `@ts-ignore` / allow-list / `<input type="number">` 禁止）。
5. **D5 Docs**: 本 spec・親 json-export-import・`spec/spec.md`・Frontend/root README・session wiki・PR 本文ゲート。

### 検討した他案（Alternatives Considered）

- **案 A**: Backend のみに任せる — Import UX が改善しないため不採用。
- **案 B**: Zod 等のスキーマライブラリ — 依存追加を避け、既存 helper と同型の手書き検証を採用。

### トレードオフ（Trade-offs）

- **メリット**: load 前に分かりやすい拒否。int32 穴を塞ぐ。テンプレート互換を維持。
- **デメリット / 受容する制約**: fix カタログ照合や `procedureId` は別タスク。空港は形式のみ（存在は load 時）。

---

## 完了条件（Success Criteria）

- [x] `flightPlan` の形状・必須フィールド・ICAO・route・重複 callsign を拒否／受理
- [x] 整数欄（initialPosition 含む）が int32 範囲外を拒否し、境界値は受理
- [x] 同梱 7 scenario JSON が parse / round-trip できる
- [x] Frontend テスト・lint・tsc・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `utility/api/scenario.ts`、`utility/api/scenario.test.ts`
- **ドキュメント**: 本 spec、親 json-export-import、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、`parseScenarioJson` / `loadScenarioAndStart` のシグネチャ、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-72）

- 共有 int32 検査、`assertFlightPlan`、配線・Jest・文書・品質ゲート

---

## 検証

- [x] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` / `npm run test:mutation:changed`
- [x] 同梱シナリオ・有効シナリオの parse / round-trip

---

## 関連ドキュメント

- [spec/20260308-json-export-import](../20260308-json-export-import/spec.md)
- [spec/20261220-scenario-initial-position-validation](../20261220-scenario-initial-position-validation/spec.md)
- [Frontend/utility/api/scenario.ts](../../Frontend/utility/api/scenario.ts)
