# セクターハンドオフ API（Sector Handoff API & HANDOFF Waypoint）— ロードマップ 3-4 Backend（spec-63）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-4（[#58](https://github.com/HorusATC/Horus/issues/58)）、緊急事態フラグ API パターン [20261220-emergency-flag-api](../20261220-emergency-flag-api/spec.md)（#191）
- **リポジトリ配置**: `spec/20261220-sector-handoff-api/spec.md`
- **スロット**: Backend API + `WaypointAction.HANDOFF` トリガ + 契約（OpenAPI / 生成型 / BFF rewrite）。Frontend UI（レーダー表示・操作）は次スライス（spec-64）。

## 概要

航空機にセクター間移管の表示／調整用フラグ `sectorHandoff`（boolean、既定 `false`）を持たせる。`POST /api/aircraft/{callsign}/sector-handoff` で手動設定・解除し、飛行計画ウェイポイントの `action == HANDOFF` 通過時に自動で `true` にする。機体は削除せず、経路進行も止めない。`towerHandoff` / `emergency` とは独立。

## 背景・課題

### 現状

- `WaypointAction.HANDOFF` は enum 予約のみで、通過時に何もしない。
- タワー移管（`towerHandoff`）は進入端への移管・削除パスであり、セクター間の表示用フラグではない。

### 課題（Problem Statement）

- 単一空域内でもセクター移管表示を訓練したいが、Backend 状態と契約が無い。
- Frontend UI（spec-64）の前に API・OpenAPI・生成型を固定する必要がある。

### なぜ今か（Motivation）

ロードマップ 3-4。Emergency Flag API（spec-61）で確立した加算フラグ＋契約スライスの型を踏襲できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 モデル**: `AircraftBase.sectorHandoff`（boolean、既定 false）。getter / setter。`HANDOFF` ウェイポイント通過で `true`（削除・ナビ進行は変えない）。`REMOVE_AIRCRAFT` は従来どおり。`towerHandoff` / `emergency` と非連動。
2. **D2 エンドポイント**: `POST /api/aircraft/{callsign}/sector-handoff`（`AtcClearanceController`、`emergency` の隣）。Body `{ "handedOff": true|false }`（`@NotNull Boolean`）。応答 `SectorHandoffResponseDto`（`success` / `callsign` / `sectorHandoff`）。400 / 404 / 409（タワー移管後）/ 405。フラグ ON でも通常の ATC 指示は受ける。
3. **D3 契約**: `AircraftLocationDto.sectorHandoff` 必須。OpenAPI・生成型・`backendRewrites` に `sector-handoff`。`location.ts` は `polledDeferred` のみ（`aircraftClass` / レーダー UI は触らない）。
4. **D4 記録・テスト**: 新 `SessionEvent` は作らない。ウェイポイント単体＋`SectorHandoffIntegrationTest` で設定・クリア・独立・エラー・位置配信を固定。
5. **D5 文書**: 本 spec・`spec/spec.md`・Backend/root README。Frontend UI・`SessionRecorder*`・`.github/**`・`scripts/**` は触らない。

### 検討した他案（Alternatives Considered）

- **案 A**: `HANDOFF` で機体を削除する — タワー移管と衝突し訓練表示が続かないため不採用。
- **案 B**: `towerHandoff` を流用する — 進入端削除パスと意味が違うため不採用。

### トレードオフ（Trade-offs）

- **メリット**: UI 前に契約が固定され、既存タワー移管・緊急フラグを壊さない。
- **デメリット / 受容する制約**: v1 は表示／調整フラグのみ。レーダー UI は spec-64。

---

## 完了条件（Success Criteria）

- [x] `handedOff` true/false が 200 で反映・クリアされる
- [x] 不正／空白コールサイン・null body・未知機・タワー移管後・非対応メソッドが 400 / 404 / 409 / 405
- [x] `HANDOFF` 通過で `sectorHandoff=true`、機体は残り次ウェイポイントへ進む
- [x] `sectorHandoff` と `towerHandoff` / `emergency` が独立し、フラグ ON でも ATC 指示が通る
- [x] OpenAPI / 生成型 / rewrite / `polledDeferred` が揃う
- [x] Backend・Frontend チェックと変異テスト（utility 変更行 0 Survived）が緑

---

## 影響範囲

- **Backend**: `AircraftBase`、`FlightPlanWaypoint` / `WaypointAction`、`ScenarioService*`、`AtcClearanceController`、DTO、`GetAllAircraftLocationsWithRiskUseCase`、単体／統合テスト
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`、`backendRewrites.mjs`、`location.ts`（partition のみ）
- **ドキュメント**: Backend README、root README、`spec/spec.md`、本 spec
- **非対象**: Frontend UI（`aircraftClass` / `drawAircraft` / `radarCanvas` / 操作パネル）、`SessionRecorder*`、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-63）

- ドメイン・API・位置 DTO・契約・テスト・文書

### Phase 2（spec-64）

- Frontend UI（レーダー表示・操作）とポーリングへのマッピング

---

## 検証

- [x] `./gradlew spotlessCheck && ./gradlew test`
- [x] Frontend `npm run api:check` / `npm test` / `lint` / `build` / `test:mutation:changed`
- [x] PR 本文 `check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。
