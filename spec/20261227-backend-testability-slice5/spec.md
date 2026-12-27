# Backend テスタビリティ T-5 スライス 5（純リファクタ）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親**: [20260317-backend-testability](../20260317-backend-testability/spec.md)（T-5）
- **スロット**: Backend のみ。API / OpenAPI / Frontend 非変更。

## 概要

`ConflictDetector` / `ConflictAlertService` を interface + Impl に分離し、本番 Bean とテストが interface に依存できるようにする。挙動・API は今日と同一。

## 背景・課題

スライス 1–4 で DIP・DTO 層・`SimulationState` を片付けた。Phase 1 残りは Conflict 系 2 クラスの interface 化。

## 方針（Decision D1–D5）

1. **D1**: `ConflictDetector` → interface（ネスト `ConflictPair` 維持）+ `ConflictDetectorImpl`。`ConflictAlertService` → interface + `ConflictAlertServiceImpl`（フィールドは `ConflictDetector` interface）。`ConflictDetectionConfig` は Bean 名維持・戻り値は interface・生成は Impl。スコープ外: `GetAllAircraftLocationsWithRiskUseCase` interface、`AircraftTestHelper`、挙動変更。
2. **D2**: 命名は `ScenarioService` / `ScenarioServiceImpl` に合わせる。テストクラス名は変えない。
3. **D3**: 既存テストは生成／型参照のみ更新（反射対象は `ConflictDetectorImpl.class`）。assertion 維持。手書き fake `ConflictDetector` で `ConflictAlertServiceImpl` を組む単体テストを 1 本追加。`LAYER_ALLOW_LIST` は空のまま。
4. **D4**: `./gradlew spotlessCheck test`（Java 21）緑。`Backend/openapi.json` 差分なし。`git diff -M` で両リネーム可視。Frontend 非変更。
5. **D5**: 本 child、親 T-5（Phase 1 Done）、`Backend/README.md`、`spec/spec.md`（T-5 行・変更履歴・spec-103 6-3 / changelog バックフィル）。root README 非変更。

## 完了条件

- [x] `ConflictDetector` / `ConflictAlertService` が interface、実装は `*Impl`
- [x] Bean 名維持・戻り値は interface
- [x] 既存テストが Impl 生成／interface 型に追従（assertion 維持）
- [x] fake `ConflictDetector` 単体テスト追加
- [x] `./gradlew spotlessCheck test` 緑（Java 21）
- [x] OpenAPI / Frontend 非変更

## 影響範囲

- `domain/.../conflict/ConflictDetector.java`（interface）・`ConflictDetectorImpl.java`
- `application/ConflictAlertService.java`（interface）・`ConflictAlertServiceImpl.java`
- `config/ConflictDetectionConfig.java`
- 関連テスト（生成・反射・fake 1 本）
- 本 spec・親 spec・`spec/spec.md`・`Backend/README.md`

## 非目標

- `GetAllAircraftLocationsWithRiskUseCase` の interface 化
- `AircraftTestHelper`
- Frontend / OpenAPI 変更
- 検出アルゴリズム・閾値の変更
