# 通過高度制限 API（管制官によるウェイポイント制約の動的設定）— ロードマップ 3-3 Backend（spec-52）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-3（[#57](https://github.com/HorusATC/Horus/issues/57)）、[spec/20261123-altitude-constraints](../20261123-altitude-constraints/spec.md)（公示制約の先読み）、[spec/20261017-waypoint-constraints](../20261017-waypoint-constraints/spec.md)、[spec/20261129-altitude-input-100ft](../20261129-altitude-input-100ft/spec.md)（100 ft 刻みは Frontend のみ）
- **リポジトリ配置**: `spec/20261220-crossing-altitude-restriction-api/spec.md`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Frontend UI・`backendRewrites.mjs` は Frontend スライス（spec-53）の範囲。

## 概要

管制官が、機のアクティブ飛行計画上の残ウェイポイントに対して通過高度制限（`AT` / `AT_OR_ABOVE` / `AT_OR_BELOW`）を動的に設定・更新・解除できるようにする。`POST /api/aircraft/{callsign}/altitude-constraint` を追加し、解除は同一エンドポイントで `constraint: "NONE"` とする（セッション記録の pathPattern を一本化する）。

## 背景・課題

### 現状

- `AltitudeConstraint` と `FlightPlanWaypoint.targetAltitude` は定義済み。SID/STAR 割当時の公示制約は先読み誘導される。
- 管制官が途中で通過高度制限を付け替える HTTP API は無い。

### 課題（Problem Statement）

- レーダー訓練で「〇〇を 9000 以上で通過せよ」などの指示をシミュレーションできない。
- 解除も別エンドポイントにするとセッション集計の pathPattern が分断される。

### なぜ今か（Motivation）

公示制約の適用（#147 系）が main に入り、管制指示としての高度制限 API がロードマップ 3-3 の次スライスになる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 エンドポイント**: `POST /api/aircraft/{callsign}/altitude-constraint`（`FlightPlanController`）。解除は `"constraint": "NONE"`。セッション記録コードは変更しない。
2. **D2 DTO**: `AltitudeConstraintRequestDto` / `AltitudeConstraintResponseDto`（`@Valid`・`@Schema`）。`fix` は残ウェイポイントの先頭一致（`currentWaypointIndex` 以降・大文字小文字無視）。`altitudeFt` は非 `NONE` で必須（1–45000）、`NONE` では null。100 ft 刻みは Backend で強制しない。
3. **D3 制約種**: `AT` / `AT_OR_ABOVE` / `AT_OR_BELOW` / `NONE`。`BETWEEN` と未知値は 400。
4. **D4 ドメイン**: `FlightPlan.withWaypointReplaced` と `AircraftBase` の状態保持更新（index / lateral / holding / procedureVerticalGuidance をリセットしない）。手続き機は `findUnreachableFixes` を即時再計算。application は interfaces を import しない。HTTP: 400 / 404 / 409。
5. **D5**: OpenAPI・生成型・README・spec・ユニット/統合/セッション記録テスト。Frontend UI は触らない。

### 検討した他案（Alternatives Considered）

- **案 A**: 解除を `DELETE` にする — セッション記録の pathPattern が分断されるため不採用。
- **案 B**: `setFlightPlan` で差し替え — index / ナビモード / 手続き垂直誘導を壊すため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存ナビ状態を保ったまま制約だけ変えられる。記録・集計が自動追従する。
- **デメリット / 受容する制約**: `BETWEEN` は単一 `targetAltitude` では表現できないため拒否。100 ft 丸めは Frontend 側。

---

## 完了条件（Success Criteria）

- [x] `POST .../altitude-constraint` で AT / AT_OR_ABOVE / AT_OR_BELOW / NONE が動く
- [x] heading / DIRECT_TO / HOLDING 中でも設定でき、`navigationMode` が応答に出る
- [x] 400 / 404 / 409 が仕様どおり
- [x] 手続き機の `unreachableAltitudeConstraints` が再計算される
- [x] セッション JSONL と `byPathPattern` に記録される
- [x] OpenAPI / 生成型 / README / spec 更新、`verify.mjs run` 緑

---

## 影響範囲

- **Backend domain / application / interfaces**: FlightPlan・AircraftBase・ScenarioService・FlightPlanController・DTO・例外
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`（加算のみ）
- **ドキュメント**: Backend README API 表、`spec/spec.md`、本 spec
- **非対象**: Frontend UI、`backendRewrites.mjs`、セッション記録フィルタ本体

---

## 実装計画

### Phase 1（本スライス）

- ドメイン immutable 置換と状態保持ミューテータ
- ScenarioService + Controller + DTO
- テスト・OpenAPI・README・spec

### Phase 2（spec-53）

- Operator UI と BFF rewrite

---

## 検証

- [x] `./gradlew test`
- [x] Frontend `npm test && npm run build`
- [x] `node scripts/verify/verify.mjs run`
- [x] PR 本文 `check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 確定）。
