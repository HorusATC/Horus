# Backend テスタビリティ T-5 スライス 4（純リファクタ）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親**: [20260317-backend-testability](../20260317-backend-testability/spec.md)（T-5）
- **スロット**: Backend のみ。API / OpenAPI / Frontend 非変更。

## 概要

`config/globals/GlobalVariables` の static `isSimulationRunning` を、注入可能な `@Component` `SimulationState`（`isRunning` / `start` / `pause`）へ置き換える。挙動・API は今日と同一。

## 背景・課題

スライス 1–3 で DIP と DTO 層違反を解消した。残る static 依存のうち、シミュレーション実行フラグはテスト間の分離と差し替えを妨げる。ConflictDetector / ConflictAlertService の interface 化は別レーン。

## 方針（Decision D1–D5）

1. **D1**: `config` に具象 `@Component` `SimulationState` を追加。非 volatile の `private boolean running`（既定 false）と `isRunning()` / `start()` / `pause()`。interface なし。
2. **D2**: `GlobalVariables` 参照をコンストラクタインジェクションで一対一置換。spawn 向け `BooleanSupplier` はライブ bean を読む。`GlobalVariables` は削除（facade なし）。可視性セマンティクスは不変（volatile / AtomicBoolean なし）。
3. **D3**: 挙動ゼロ変更。`Backend/openapi.json` バイト同一。Frontend 非変更。
4. **D4**: 統合テストは `@Autowired SimulationState`、単体は `new SimulationState()`。既存 assertion 維持。spec-101 の背景スケジューラ隔離は維持。`SimulationTickSchedulerTest` で pause 時 no-op / start 時 advance を注入インスタンスで確認。auto-spawn 系統合テストを複数回実行してフレークなしを確認。
5. **D5**: 本 child、親 T-5（GlobalVariables フェーズ完了）、`Backend/README.md`、`spec/spec.md`（T-5 行・変更履歴）。Frontend / root README / 6-3 行は触らない。

## 完了条件

- [x] 本番が `SimulationState` のみを参照し、`GlobalVariables` が存在しない
- [x] `SimulationController` / `ScenarioController` / `SimulationTickScheduler` がコンストラクタ注入
- [x] 既存テストが bean 経由に追従（assertion 維持）
- [x] `SimulationTickSchedulerTest` が注入インスタンスで pause / start を検証
- [x] `./gradlew spotlessCheck test` 緑（Java 21）
- [x] OpenAPI / Frontend 非変更

## 影響範囲

- `config/SimulationState.java`（新規）・`GlobalVariables.java`（削除）・`globals/` ディレクトリ削除
- `SimulationController` / `ScenarioController` / `SimulationTickScheduler`
- 関連テスト（~28 ファイル）
- 本 spec・親 spec・`spec/spec.md`・`Backend/README.md`

## 非目標

- ConflictDetector / ConflictAlertService の interface 化
- volatile / AtomicBoolean への変更
- Frontend / OpenAPI 変更
