# Backend テスタビリティ T-5 スライス 3（純リファクタ）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親**: [20260317-backend-testability](../20260317-backend-testability/spec.md)（T-5）
- **スロット**: Backend のみ。API / OpenAPI / Frontend 非変更。

## 概要

`LAYER_ALLOW_LIST` に残っていた DTO マッピング系 5 エントリを解消する。application が参照する DTO を `interfaces/dto` から `shared/dto` へ純移動し、`ProcedureSpawnSupport` は domain の `ProcedureDirectory` へ依存逆転する。挙動・API は今日と同一。

## 背景・課題

スライス 1–2 で経路提案・MSAW・ATIS の DIP を解消し allow-list は 5 件まで縮小した。残りは application が `interfaces.dto` / `ProcedureCatalog` 具象を直接 import している層違反である。

## 方針（Decision D1–D5）

1. **D1**: 次の DTO を `interfaces/dto` → `shared/dto` へ純移動（package / import のみ。クラス名・フィールド・注釈は不変）: `AircraftLocationDto`、`ConflictAlertDto`、`ConflictStatisticsDto`、`WakeCategoryCode`、`CreateAircraftDto`、`FlightPlanDto`、`FlightPlanWaypointDto`、`SpawnWithFlightPlanDto`、`InitialPositionDto`、`ScenarioDepartDto`、`DepartRequestDto`（および shared が interfaces/infrastructure を import しないための必要なもの）。domain に `ProcedureDirectory#findById(String)` を定義し、`ProcedureCatalog` が実装、`ProcedureSpawnSupport` が依存。Bean 配線と実行時挙動は不変。`GlobalVariables` は範囲外。
2. **D2**: API / OpenAPI / 応答は不変（`Backend/openapi.json` バイト同一）。Frontend 非変更。
3. **D3**: 既存テストは import のみ追従。`ProcedureDirectory` の fake で `ProcedureSpawnSupport` を構築する単体テストを追加。`LAYER_ALLOW_LIST` を空にする（規則は厳格のまま）。wire DTO の素の ICAO `String` 免除を `interfaces/` に加え `shared/dto/` にも適用（型付けは OpenAPI 不変条件に反するため。airport-type 方針のパッケージ追随）。`./gradlew spotlessCheck test`（Java 21）。
4. **D4**: 本 child、親 T-5（残りは `GlobalVariables` / `SimulationStateProvider`）、`Backend/README.md`、`spec/spec.md`（T-5 行は 🔄・6-2 の陳腐化した残り表記を事実に合わせて整理、変更履歴）。
5. **D5**: 移動ファイルは `git diff -M` で rename（package/import 行のみ差分）。新規コメントなし。既存コメントはファイルと共に移動。

## 完了条件

- [x] 上記 DTO が `shared/dto` にあり、application が `interfaces` / `infrastructure` を import しない
- [x] `ProcedureSpawnSupport` が `ProcedureDirectory` のみに依存（`ProcedureCatalog` 具象 import なし）
- [x] `LAYER_ALLOW_LIST` が空
- [x] fake `ProcedureDirectory` 単体テストあり
- [x] `./gradlew spotlessCheck test` 緑
- [x] OpenAPI / Frontend 非変更

## 影響範囲

- `shared/dto/*`（移動）・`domain/.../procedure/ProcedureDirectory.java`（新規）
- `ProcedureCatalog` / `ProcedureSpawnSupport` / application・interfaces の import
- `ArchitectureRulesTest`（allow-list 空化）
- 関連テスト（import / fake 追加）
- 本 spec・親 spec・`spec/spec.md`・`Backend/README.md`

## 非目標

- ConflictDetector / ConflictAlertService の interface 化
- SimulationService / GlobalVariables 抽象化
- Frontend / OpenAPI 変更
