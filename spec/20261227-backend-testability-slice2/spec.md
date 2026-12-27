# Backend テスタビリティ T-5 スライス 2（純リファクタ）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親**: [20260317-backend-testability](../20260317-backend-testability/spec.md)（T-5）
- **スロット**: Backend のみ。API / OpenAPI / Frontend 非変更。

## 概要

`MsawDetector` と `AtisService` が infrastructure カタログに直接依存していたのを、domain の `MsaDataSource` / `RunwayDataSource` / `AirportDirectory` へ依存逆転する。`MsaCatalog.MsaArea` / `LatLon` を domain の `MsaArea` / `MsaLatLon` に移す。挙動・API は今日と同一。

## 背景・課題

スライス 1 で `RouteSuggestionService` の DIP を解消した。残る層違反のうち、MSAW / ATIS のデータ読み出しはカタログ具象への直接依存で、fake 差し替えと ArchUnit allow-list 縮小の対象になる。Conflict / GlobalVariables / DTO マッピングは別レーン。

## 方針（Decision D1–D5）

1. **D1**: domain に `MsaDataSource`（msaw パッケージ、`MsawDetector` が使う getter のみ）、`RunwayDataSource`（`getAllRunways`）、`AirportDirectory`（`find` / `all`）。`MsaArea` / `MsaLatLon` を domain へ移動。`MsaCatalog` / `RunwayCatalog` / `AirportCatalog` がそれぞれ実装。`AtcSimulatorDomainConfig` で単一実装を配線。
2. **D2**: API / OpenAPI / 応答は不変。Frontend 非変更。
3. **D3**: `ArchitectureRulesTest.LAYER_ALLOW_LIST` から `MsawDetector` と `AtisService` を削除（7 → 5）。追加なし。Conflict / GlobalVariables / ProcedureSpawnSupport / AircraftBase / HoldingPatternGeometry は触らない。
4. **D4**: 既存テストは import / 型 / コンストラクタのみ追従。`MsaDataSource` / `RunwayDataSource` / `AirportDirectory` の fake で `MsawDetector` と `AtisService` を構築する単体テストを追加。`./gradlew spotlessCheck test`（Java 21）。
5. **D5**: 本 child、親 T-5、`Backend/README.md`、`spec/spec.md`（T-5 行・T-10 ✅・T-8 ⏸・5-4 残りを加重交通ミックス Deferred と明記、変更履歴）。3-2 行は編集しない。

## 完了条件

- [x] `MsawDetector` が `MsaDataSource` / `RunwayDataSource` のみに依存（infrastructure import なし）
- [x] `AtisService` が `AirportDirectory` のみに依存（infrastructure import なし）
- [x] `LAYER_ALLOW_LIST` が 5 エントリ（MsawDetector / AtisService 削除済み）
- [x] fake データソース単体テストあり
- [x] `./gradlew spotlessCheck test` 緑
- [x] OpenAPI / Frontend 非変更

## 影響範囲

- `domain/.../msaw/MsaDataSource.java` / `MsaArea.java` / `MsaLatLon.java`（新規）
- `domain/.../airport/RunwayDataSource.java` / `AirportDirectory.java`（新規）
- `MsaCatalog` / `RunwayCatalog` / `AirportCatalog` / `MsawDetector` / `AtisService` / `AtcSimulatorDomainConfig`
- `ArchitectureRulesTest`（allow-list 縮小）
- 関連テスト（import / 型 / fake 追加）
- 本 spec・親 spec・`spec/spec.md`・`Backend/README.md`

## 非目標

- ConflictDetector / ConflictAlertService の interface 化
- SimulationService / GlobalVariables 抽象化
- DTO マッピング allow-list 解消
- Frontend / OpenAPI 変更
- Hold（3-2）レーンへの干渉
