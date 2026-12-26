# シナリオ合成気象セル API（Weather slice 1 / Backend）— ロードマップ 6-3（spec-86 / #70）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、風場抽象 [20261227-wind-field-abstraction](../20261227-wind-field-abstraction/spec.md)（spec-84）
- **リポジトリ配置**: `spec/20261227-weather-cells-api/spec.md`
- **前提 main**: `3560bb3fbcee2e2c5903d6cf1db428feaba42c02`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。セルは機体運動に影響しない（後続スライス）。リアルタイム気象フィードなし。

## 概要

シナリオ合成気象の第1スライス。`POST /api/scenario/load` に任意の `weather.cells` を追加し、`GET /api/scenario/weather` で現在セルを読む。気象はシナリオ設定の合成データで、後から実データを差し込める口（`WeatherCellProvider`）を用意する。既存の load 応答・挙動は非破壊。

## 背景・課題

### 現状

- 風は一様 `WindField`（spec-84）まで。気象レーダー／通過不能セルの API・ストアはない。
- シナリオ load は機体・ATIS・autoSpawn までで、気象ブロックがない。

### 課題（Problem Statement）

- 6-3 の Frontend オーバーレイが依存する `GET /api/scenario/weather` と、シナリオ JSON でのセル定義が無い。

### なぜ今か（Motivation）

風場抽象が入り、RadarCanvas レイヤー分割も揃った。セルはまず保存・読取だけにし、機体影響は後続に分離するのが安全。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 JSON**: `weather: { cells: [...] }`（将来 `weather.wind` 用の入れ物）。各セルは円のみ。必須: `latitude` (-90..90)、`longitude` (-180..180)、`radiusNm` (0.5..200)、`intensity` (`LIGHT`/`MODERATE`/`HEAVY`/`EXTREME`)。任意: `baseAltitudeFt` / `topAltitudeFt` (0..60000)。最大 20。空配列は気象なし。
2. **D2 Validation**: 順序は request bean → 既存 load 検査 → autoSpawn → weather → pause/reset。`ScenarioLoadDto.weather` と cells に `@Valid` を付けず、`WeatherRequestSupport` で手動検証（spec-82 同型）。制約失敗は `VALIDATION_ERROR`（キー例 `weather.cells[0].radiusNm`）。件数超過・base>top は `{success:false,message}`。型不正は `JSON_PARSE_ERROR`。失敗時は前回セルを保持。
3. **D3 API**: `GET /api/scenario/weather` → 常に 200 `{ cellCount, cells }`（シナリオ順。高度 null はキー省略。OpenAPI では `baseAltitudeFt` / `topAltitudeFt` を required に含めないことで省略を表す）。気象なしは `0` / `[]`。
4. **D4 Domain**: `WeatherCellProvider.currentCells()`、`WeatherCell`、`WeatherCellIntensity`、実装 `ScenarioWeatherStore`（実データ差し替え口）。
5. **D5 Lifecycle**: 成功 load で置換。`weather` 欠如／null でクリア。置換は `replacePendingDuringReset` 内（`atisService.resetToDefaults()` 近傍）。ポーズは保持。失敗 load は前回維持。機体影響なし。

### 検討した他案（Alternatives Considered）

- **load 応答に weather を載せる**: 既存応答を変えず GET を分離（D3）。
- **cells に `@Valid` カスケード**: 既存エラー優先を壊すため不採用（D2）。

### トレードオフ（Trade-offs）

- **メリット**: 加算のみで Frontend がセルを描ける。実データ用シームを先に切る。
- **デメリット**: 本スライスではセルは表示用ストアのみ（運動・回避なし）。

### 非目標（Non-goals）

- 機体への気象影響、高度別風、リアルタイムフィード、Frontend UI、サンプルシナリオ変更

---

## 完了条件（Success Criteria）

- [x] 任意 `weather`；欠如／null／空配列でクリア
- [x] `GET /api/scenario/weather` の D3 形（高度省略含む）
- [x] 検証順・エラー形・失敗時状態保持
- [x] `WeatherCellProvider` / `ScenarioWeatherStore`
- [x] OpenAPI / 生成型 / README / 統合テスト

---

## 影響範囲

- **Backend**: `ScenarioLoadDto`、`ScenarioController`、weather DTO、`WeatherRequestSupport`、domain / store、`openapi.json`、テスト、README
- **Frontend**: `types/api.generated.ts` のみ
- **ドキュメント**: 本 spec、`spec/spec.md`（6-3・7-1・履歴）、ルート README
- **触れない**: `WindField` / `UniformWindField` / `setAmbientWind`、ATIS、スケジューラ、コンフリクト、サンプルシナリオ、Frontend ソース（生成型以外）

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm ci && npm run api:generate && npm run api:check && npm run typecheck && npm run lint && npm run knip && npm test`
