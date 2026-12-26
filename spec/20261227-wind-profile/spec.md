# シナリオ高度別風プロファイル（Backend）— ロードマップ 6-1 / 6-3（spec-89）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-1・6-3、風場抽象 [20261227-wind-field-abstraction](../20261227-wind-field-abstraction/spec.md)（spec-84）、気象セル [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）
- **リポジトリ配置**: `spec/20261227-wind-profile/spec.md`
- **前提 main**: `bbdd121931002a9e09ca8b95da9d265824c1575e`
- **スロット**: Backend 中心。OpenAPI / 生成型は加算のみ。ATIS は独立のまま。

## 概要

シナリオ JSON の任意 `weather.windProfile` で高度別風を定義し、プロファイル読込中は一様 ATIS 風の tick 押し出しの代わりに `AltitudeWindProfileField` を機体へ渡す。セル API・ATIS 報告は非破壊。

## 背景・課題

### 現状

- 機体運動は `WindField`（spec-84）だが本番は常に `UniformWindField.of(sessionWind)`。
- `weather.cells`（spec-86）はあるが風プロファイル欄はない。

### 課題（Problem Statement）

- 高度で風が変わる訓練シナリオを表現できない。

### なぜ今か（Motivation）

WindField と weather ブロックの入れ物が揃った。高度別風だけを加算する。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 JSON**: 任意 `weather.windProfile` = `{ altitudeFt, directionDeg, speedKt }[]`。高度 0..60000・方位 1..360・速度 0..99（0=calm、方位は無視）。最大 10・高度は厳密昇順。`weather.cells` は weather があるとき従来どおり必須。`windProfile: []` はプロファイルなし。
2. **D2 Validation**: cells のあと `WeatherRequestSupport` で手動検証。制約失敗は `VALIDATION_ERROR`（キー例 `weather.windProfile[1].speedKt`）。件数超過・非昇順は `{success:false,message}`。型不正は `JSON_PARSE_ERROR`。失敗 load は前回プロファイルとセルを保持。
3. **D3 補間**: 範囲外は端点クランプ。速度は線形、方位は最短弧（ちょうど 180° は時計回り固定）。整数へ丸め。単一レベルは全高度一定。プロファイルなしは従来どおり `UniformWindField.of(sessionWind)`。
4. **D4 ATIS / ライフサイクル**: ATIS は独立（報告・受理はセッション地表風のまま）。プロファイル読込中は ATIS 風変更が機体運動に効かない。成功 load で置換、weather 欠如または windProfile 欠如でクリア、失敗は保持、ポーズは保持。
5. **D5 配線**: `GET /api/scenario/weather` は `{cellCount,cells}` に加え、読込時のみ `windProfile`。`WindFieldProvider`（`ScenarioWindProfileStore`）、`WindProfileLevel`、`AltitudeWindProfileField`、`WindProfileLevelDto`、`Supplier<WindField>` bean。`AircraftRepositoryInMemory` は `WindField` を push。無引数コンストラクタは維持。`AtisService` / `AircraftBase` / `KinematicStep` は変更しない。

### 検討した他案（Alternatives Considered）

- **ATIS 風をプロファイル地表に同期**: ATIS 独立（D4）のため不採用。
- **cells ストアにプロファイル同居**: シーム分離のため `ScenarioWindProfileStore` を採用（D5）。

### トレードオフ（Trade-offs）

- **メリット**: シナリオで高度別風を訓練できる。プロファイルなしはバイト互換。
- **デメリット**: 水平シアー・突風なし。セルは依然として運動に影響しない。

### 非目標（Non-goals）

- 気象セルの機体影響、リアルタイムフィード、Frontend UI、サンプルシナリオ変更

---

## 完了条件（Success Criteria）

- [x] D1–D5 の JSON・検証・補間・ATIS 独立・配線
- [x] 単体（クランプ・補間・360/0・180°・calm・単一レベル・equals/hashCode）
- [x] 統合（境界・エラー形・クリア・失敗保持・ポーズ保持）
- [x] E2E（高度差で GS/track、プロファイル中の ATIS 風変更は運動不変、ATIS GET 不変）
- [x] 既存風テスト・`NoWindKinematicsGoldenTest` 緑
- [x] OpenAPI / 生成型 / README / 本 spec / `spec/spec.md`

---

## 影響範囲

- **Backend**: weather DTO、`WeatherRequestSupport`、`ScenarioController`、domain atmosphere / Atmosphere VO、`ScenarioWindProfileStore`、`AircraftRepositoryInMemory`、`AtcSimulatorDomainConfig`、openapi、テスト、README
- **Frontend**: `types/api.generated.ts` のみ（加算）
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Backend / Frontend README
- **触れない**: `AtisService`、`AircraftBase`、`KinematicStep`（変更なし）

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
