# parseScenarioJson 任意フィールド検証（`depart` / `atis` / `procedureId` / `transitionId`）（spec-73）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **親 / 関連**: [spec/20260308-json-export-import](../20260308-json-export-import/spec.md) Optional、[20261220-scenario-initial-position-validation](../20261220-scenario-initial-position-validation/spec.md)（spec-71）、[20261226-scenario-flight-plan-validation](../20261226-scenario-flight-plan-validation/spec.md)（spec-72）、ロードマップ [spec/spec.md](../spec.md) Phase 1-2
- **リポジトリ配置**: `spec/20261227-scenario-optional-fields-validation/spec.md`
- **スロット**: Frontend のみ（`utility/api/scenario.ts`・テスト・文書）。`Backend/**` は触らない。

## 概要

シナリオ JSON のインポート（`parseScenarioJson` / `scenarioFromUnknown`）で、任意フィールド `depart`・`procedureId`・`transitionId`（機体ごと）とトップレベル `atis` を、Backend OpenAPI / DTO 制約に合わせて検証する。spec-71（`initialPosition`）と spec-72（`flightPlan`）のあとに残っていた Import 時バリデーションを完了する。

## 背景・課題

### 現状（変更前）

- `depart` / `atis` / `procedureId` / `transitionId` は Import では未検証。形状・型・範囲の不正は `POST /api/scenario/load` まで到達する。

### 課題（Problem Statement）

- 不正な DEPART シードや ATIS 配列、非 string の手続き ID が Import を通過し、load 時の Bean Validation / コントローラ検査で初めて 400 になる。

### なぜ今か（Motivation）

spec-71/72 と同じ utility へ薄いスライスで足せる。同梱 7 JSON はすでに有効な任意フィールド（または省略）を持つ。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Helper**: 純関数 `assertDepart` / `assertProcedureRefs`（各機、`assertFlightPlan` のあと）と `assertAtisSeeds`（トップレベル `atis` を一度）。既存の `aircraftContext`・`assertNonBlankStringField`・共有 int32 検査を再利用。エラーは `Invalid aircraft[i] (CALLSIGN) depart.<field>: ...` と `Invalid atis[j].<field>: ...`。
2. **D2 Fields**（Backend DTO / OpenAPI / `ScenarioController` / `ProcedureSpawnSupport` に整合。提案と差があれば Backend を優先）:
   - `depart`: 省略・`null` 可。非 null 時は非配列 object。`airportIcao` 非空白・trim 後 4 英字、`runwayDesignator` 非空白 string、`climbAltitudeFt` 必須 int32 かつ `[1000, 45000]`、`initialHeadingDeg` 任意（省略・`null` 可）有限 number かつ `[0, 360)`
   - `procedureId` / `transitionId`: 省略・`null` 可。非 null 時は string（空白可。カタログ存在は対象外）
   - `atis`: 省略・`null` 可。非 null 時は配列。各要素は非 null object、`icao` 非空白・trim 後 4 英字、`runwayInUse` 非空白 string
   - **Backend との差分**:
     - Bean Validation は `icao` / `airportIcao` を `@NotBlank` のみとするが、load 時の `AirportIcao.parse` 相当として Frontend でも 4 英字形式を要求する（存在確認は load 側）。滑走路・手続きのカタログ照合は対象外
     - Backend（Spring Boot 4 / Jackson 3 既定）のスカラー強制（string→number・小数切り捨て・空文字→null・number→string）は意図的にミラーしない。Frontend Import は OpenAPI の契約型を厳守し、spec-71 / spec-72 と同じ方針とする。Horus export はこうした値を出さない。手編集の異常例として Frontend が拒否し Backend が受け得るもの: `depart.climbAltitudeFt: "5000"` または `5000.7`、`initialHeadingDeg: "90"` または `""`、`runwayDesignator: 22`、数値の `atis[].runwayInUse`、数値の `procedureId` / `transitionId`
3. **D3 Scope**: Frontend のみ。公開シグネチャ不変。`Backend/**` ゼロ変更。API 振る舞い不変。
4. **D4 Tests**: Jest で形状・型・範囲・境界・null vs 省略・同梱 7 JSON round-trip。品質ゲート: `npm test` / `lint` / `tsc --noEmit` / `build` / `test:mutation:changed`（utility 0 Survived / 0 NoCoverage。disable / `@ts-ignore` / allow-list / `<input type="number">` 禁止）。
5. **D5 Docs**: 本 spec・親 json-export-import・`spec/spec.md`・Frontend/root README・session wiki・PR 本文ゲート。

### 検討した他案（Alternatives Considered）

- **案 A**: Backend のみに任せる — Import UX が改善しないため不採用。
- **案 B**: Zod 等のスキーマライブラリ — 依存追加を避け、既存 helper と同型の手書き検証を採用。

### トレードオフ（Trade-offs）

- **メリット**: load 前に分かりやすい拒否。テンプレート互換を維持。
- **デメリット / 受容する制約**: 滑走路・手続き・空港の実在確認は load 時のまま。Jackson が強制する string/小数/空文字などのスカラーは Import で拒否する（意図的）。

---

## 完了条件（Success Criteria）

- [x] `depart` / `procedureId` / `transitionId` / `atis` の形状・型・範囲を拒否／受理
- [x] null と省略を区別せず任意として受理し、非 null の不正値は拒否
- [x] 同梱 7 scenario JSON が parse / round-trip できる
- [x] Frontend テスト・lint・tsc・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `utility/api/scenario.ts`、`utility/api/scenario.test.ts`
- **ドキュメント**: 本 spec、親 json-export-import、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、`parseScenarioJson` / `loadScenarioAndStart` のシグネチャ、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-73）

- `assertDepart` / `assertProcedureRefs` / `assertAtisSeeds`、配線・Jest・文書・品質ゲート

---

## 検証

- [x] `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` / `npm run test:mutation:changed`
- [x] 同梱シナリオ・有効シナリオの parse / round-trip

---

## 関連ドキュメント

- [spec/20260308-json-export-import](../20260308-json-export-import/spec.md)
- [spec/20261220-scenario-initial-position-validation](../20261220-scenario-initial-position-validation/spec.md)
- [spec/20261226-scenario-flight-plan-validation](../20261226-scenario-flight-plan-validation/spec.md)
- [Frontend/utility/api/scenario.ts](../../Frontend/utility/api/scenario.ts)
