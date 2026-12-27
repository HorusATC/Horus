# Backend テスタビリティ T-5 スライス 1（純リファクタ）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親**: [20260317-backend-testability](../20260317-backend-testability/spec.md)（T-5）
- **スロット**: Backend のみ。API / OpenAPI / Frontend 非変更。

## 概要

`RouteSuggestionService` が infrastructure の `AtsRouteFixPositionRepository` / `AirportCatalog` に直接依存していたのを、domain の `RouteDataRepository` へ依存逆転する。共有テストフィクスチャを追加する。挙動・API は今日と同一。

## 背景・課題

application が infrastructure 具象に依存し DIP に反する。ArchUnit の `LAYER_ALLOW_LIST` に `RouteSuggestionService` が載っていた。`Waypoint` / `Route` / `RiskAssessment` のテスト組み立てが各テストに散在していた。

## 方針（Decision D1–D5）

1. **D1**: domain に `RouteDataRepository`（`getWaypoints` / `getRadioNavigationAids` / `getAtsLowerRoutes` / `getRnavRoutes` / `findAirportByIcao`）。`AtsRouteFixPositionRepository` が実装し、空港はコンストラクタで渡した `AirportCatalog` へ委譲。`AtcSimulatorDomainConfig` で配線。
2. **D2**: API / OpenAPI / 応答は不変。
3. **D3**: 対象は `RouteSuggestionService` と配線のみ。Conflict / GlobalVariables / MSAW は触らない。`TestFixtures` に `wp` / `route` / `rp` / `airport` / `riskAssessment` を置き、既存テストの重複ヘルパーを寄せる。ArchUnit allow-list は追加せず、解消した `RouteSuggestionService` エントリを削除。
4. **D4**: 既存テストは import / コンストラクタのみ追従。`RouteDataRepository` の fake で `RouteSuggestionService` を構築する単体テストを追加。
5. **D5**: 本 child、親 T-5、`spec/spec.md`（T-5 🔄・スライス 1 Done、古いコードベース行の修正）、`Backend/README.md`。

## 完了条件

- [x] `RouteSuggestionService` が `RouteDataRepository` のみに依存（infrastructure import なし）
- [x] `TestFixtures` が利用可能
- [x] fake リポジトリ単体テストあり
- [x] `./gradlew spotlessCheck test` 緑
- [x] OpenAPI / Frontend 非変更

## 影響範囲

- `domain/.../fix/RouteDataRepository.java`（新規）
- `AtsRouteFixPositionRepository` / `RouteSuggestionService` / `AtcSimulatorDomainConfig`
- `ArchitectureRulesTest`（allow-list 縮小）
- `TestFixtures` と関連テスト
- 本 spec・親 spec・`spec/spec.md`・`Backend/README.md`

## 非目標

- ConflictDetector / ConflictAlertService の interface 化
- SimulationService / GlobalVariables 抽象化
- Frontend / OpenAPI 変更
