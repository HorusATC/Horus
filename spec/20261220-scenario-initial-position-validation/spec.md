# parseScenarioJson `initialPosition` 詳細バリデーション — Issue #83（spec-71）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連 Issue**: [#83](https://github.com/HorusATC/Horus/issues/83)
- **親 / 関連**: [spec/20260308-json-export-import](../20260308-json-export-import/spec.md) Optional、ロードマップ [spec/spec.md](../spec.md) Phase 1-2
- **リポジトリ配置**: `spec/20261220-scenario-initial-position-validation/spec.md`
- **スロット**: Frontend のみ（`utility/api/scenario.ts`・テスト・文書）。`Backend/**` は触らない。

## 概要

シナリオ JSON のインポート（`parseScenarioJson` / `scenarioFromUnknown`）で、各機の `initialPosition` を OpenAPI `InitialPositionDto` に合わせて検証する。空オブジェクトや型不正を `POST /api/scenario/load` 前に拒否し、機体 index・callsign・フィールド名付きの明確なエラーを返す。

## 背景・課題

### 現状（変更前）

- `initialPosition` の存在（非 null）と `flightPlan.callsign` の string のみ検証。
- `initialPosition: {}` や配列・プリミティブは通過し、load 時に Backend 400 になる。

### 課題（Problem Statement）

- インポート時点でフィールド欠落・型不正を検知できず、メッセージも曖昧。
- Issue #83 / 親 spec Optional で厳密バリデーションが残課題だった。

### なぜ今か（Motivation）

Frontend のみの薄いスライスで #83 を閉じられ、既存テンプレート（Haneda 28 機など）はすでに有効な `initialPosition` を持つため退行リスクが低い。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Helper**: 純関数 `assertInitialPosition(value, index, callsign?)` を追加し、既存の存在チェックの直後に各機へ呼ぶ。`initialPosition` は非 null・非配列の object。
2. **D2 Fields**: 6 フィールドを検証。
   - `latitude` / `longitude`: 必須・有限 number・範囲 `[-90,90]` / `[-180,180]`
   - `altitude` / `heading` / `groundSpeed` / `verticalSpeed`: 必須・有限 number・`Number.isInteger`（OpenAPI int32）
   - エラー形式: `Invalid aircraft[i] (CALLSIGN) initialPosition.<field>: ...`（欠落 / 型 / 非有限 / 非整数 / 範囲外を区別。callsign 空なら括弧省略）
3. **D3 Scope**: Frontend のみ。`parseScenarioJson` / `loadScenarioAndStart` の公開シグネチャは不変。`Backend/**` ゼロ変更。
4. **D4 Tests**: Jest で形状・欠落・型・NaN/Infinity・非整数・範囲外・境界・テンプレート round-trip。品質ゲート: `npm test` / `lint` / `build` / `test:mutation:changed`（utility 0 Survived / 0 NoCoverage。新規 disable コメント禁止）。
5. **D5 Docs**: 本 spec・`spec/spec.md`・Frontend/root README・session wiki・PR 本文ゲート。

### 検討した他案（Alternatives Considered）

- **案 A**: Backend のみに任せる — インポート UX が改善しないため不採用（Issue の動機と逆）。
- **案 B**: Zod 等のスキーマライブラリ — 依存追加を避け、既存 `assertSpawnTime` と同型の手書き検証を採用。

### トレードオフ（Trade-offs）

- **メリット**: load 前に分かりやすい拒否。テンプレート互換を維持。
- **デメリット / 受容する制約**: `flightPlan` 他フィールドの厳密検証は本スライス外（親 Optional の残り）。高度の 100 ft 刻みは開始高度に適用しない（既存方針）。

---

## 完了条件（Success Criteria）

- [x] `{}` / 配列 / プリミティブの `initialPosition` を拒否
- [x] 6 フィールドの欠落・型不正・非有限・（整数欄の）非整数・lat/lon 範囲外を拒否し、境界値は受理
- [x] 既存テンプレート（Haneda 28 機含む）と有効 round-trip が通る
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `utility/api/scenario.ts`、`utility/api/scenario.test.ts`
- **ドキュメント**: 本 spec、親 json-export-import Optional、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、`parseScenarioJson` / `loadScenarioAndStart` のシグネチャ、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-71）

- `assertInitialPosition` と配線・Jest・文書・品質ゲート

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build` / `npm run test:mutation:changed`
- [x] テンプレート・有効シナリオの parse / round-trip

---

## 関連ドキュメント

- [Issue #83](https://github.com/HorusATC/Horus/issues/83)
- [spec/20260308-json-export-import](../20260308-json-export-import/spec.md)
- [Frontend/utility/api/scenario.ts](../../Frontend/utility/api/scenario.ts)
