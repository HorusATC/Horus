# 緊急事態フラグ API（Aircraft Emergency Flag）— ロードマップ 5-5 Backend（spec-61）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-5（[#68](https://github.com/HorusATC/Horus/issues/68)）、緊急スコーク表示 [spec/20261121-emergency-squawk](../20261121-emergency-squawk/spec.md)（#119・独立）
- **リポジトリ配置**: `spec/20261220-emergency-flag-api/spec.md`
- **スロット**: Backend API + 契約（OpenAPI / 生成型 / BFF rewrite）。Frontend UI（ラベル・操作パネル）は次スライス（spec-62）。

## 概要

航空機に訓練用の緊急事態フラグ（`NONE` / `MAYDAY` / `PAN_PAN`）を付けられるようにする。`POST /api/aircraft/{callsign}/emergency` で設定・解除し、位置 API の加算フィールド `emergency` で配信する。SSR スコーク（7500/7600/7700 の HIJK/RDOF/EMRG 表示）とは完全に独立する。

## 背景・課題

### 現状

- `squawk` と緊急スコーク視覚強調（#119）は実装済み。
- 「メーデー／パンパン」をスコークと別の訓練フラグとして持つドメイン状態・API は無い。

### 課題（Problem Statement）

- スコーク 7700 とメーデー宣言は運用上別概念だが、シミュレータでは区別できない。
- Frontend UI（spec-62）に先立ち、Backend 契約を固定する必要がある。

### なぜ今か（Motivation）

ロードマップ 5-5。セッション記録・採点が揃い、緊急事態フラグの Backend スライスに着手できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 モデル**: `EmergencyStatus`（`NONE` / `MAYDAY` / `PAN_PAN`）を `AircraftBase` に保持。`setEmergencyStatus` は非 null 必須・`requireApproachControl()`（タワー移管後 409）。**`squawk` と相互に書き換えない・導出しない**。飛行挙動・自由文理由・シナリオシードは v1 範囲外。
2. **D2 エンドポイント**: `POST /api/aircraft/{callsign}/emergency`（`AtcClearanceController`、`squawk` の隣）。Body `{ "emergency": "MAYDAY" }`（trim + upper）。`NONE` でクリア。応答 `EmergencyResponseDto`。400 / 404 / 409 / 405。
3. **D3 契約**: `AircraftLocationDto.emergency` 必須。OpenAPI・生成型・`backendRewrites` に `emergency`。`location.ts` は `polledDeferred` で型網羅（`aircraftClass` / ポーリング実行は触らない）。
4. **D4 記録・テスト**: 新 `SessionEvent` は作らない（`OperatorInputRecordingFilter` が自動記録）。`EmergencyFlagIntegrationTest` で設定・クリア・独立・エラーを固定。
5. **D5 文書**: 本 spec・`spec/spec.md`・Backend/root README。Frontend UI コンポーネント・`SessionRecorder*`・`.github/**`・`scripts/**` は触らない。

### 検討した他案（Alternatives Considered）

- **案 A**: 緊急フラグをスコークから導出する — #119 表示と結合し訓練上の独立性を失うため不採用。
- **案 B**: `DELETE` でクリア — セッション pathPattern が分断されるため、`NONE` で統一。

### トレードオフ（Trade-offs）

- **メリット**: UI 前に契約が固定され、スコーク表示を壊さない。
- **デメリット / 受容する制約**: v1 はフラグのみ（理由文・挙動変化・シナリオシードなし）。レーダー表示は spec-62。

---

## 完了条件（Success Criteria）

- [x] `MAYDAY` / `PAN_PAN` / `NONE`（大小・前後空白可）が 200 で反映される
- [x] 不正値・未知コールサイン・タワー移管後・非対応メソッドが 400 / 404 / 409 / 405
- [x] `emergency` と `squawk` が独立
- [x] OpenAPI / 生成型 / rewrite / `polledDeferred` が揃う
- [x] Backend・Frontend チェックと変異テスト（utility 変更行 0 Survived）が緑

---

## 影響範囲

- **Backend**: `EmergencyStatus`、`AircraftBase`、`ScenarioService*`、`AtcClearanceController`、DTO、`GetAllAircraftLocationsWithRiskUseCase`、統合テスト
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`、`backendRewrites.mjs`、`location.ts`（partition のみ）
- **ドキュメント**: Backend README、root README、`spec/spec.md`、本 spec
- **非対象**: Frontend UI（`aircraftClass` / `drawAircraft` / `radarCanvas` / `squawkControl` / `controlAircraft`）、`SessionRecorder*`、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-61）

- ドメイン・API・位置 DTO・契約・テスト・文書

### Phase 2（spec-62）

- Frontend UI（ラベル・操作）とポーリングへのマッピング

---

## 検証

- [x] `./gradlew spotlessCheck && ./gradlew test`
- [x] Frontend `npm run api:check` / `npm test` / `typecheck` / `lint` / `prettier` / `build` / `test:mutation:changed`
- [x] PR 本文 `check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。
