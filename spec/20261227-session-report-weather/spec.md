# セッションレポート気象サマリ（`GET /api/session/report` + Operator REPORT）— spec-121 / session-report-weather

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-3 / 6-3（[#66](https://github.com/HorusATC/Horus/issues/66)、[#70](https://github.com/HorusATC/Horus/issues/70)）、記録 [20261227-session-weather-alert-recording](../20261227-session-weather-alert-recording/spec.md)（spec-106）、タイムライン UI [20261227-session-weather-alert-timeline](../20261227-session-weather-alert-timeline/spec.md)（spec-108）、集計 API [20261220-session-report-api](../20261220-session-report-api/spec.md)、採点 [20261220-session-scoring-api](../20261220-session-scoring-api/spec.md)
- **リポジトリ配置**: `spec/20261227-session-report-weather/spec.md`
- **前提 main**: `54aa255af8ed5a6b231edfa8af51972bfcd91156`
- **スロット**: Backend + OpenAPI + Frontend。加算 API のみ。`SessionScoringCalculator` と既存レポート欄は不変。

## 概要

`WEATHER_ALERT_CHANGE` から気象アラート・エピソードを再構成し、`GET /api/session/report` に加算の `weather` オブジェクトを載せる。Operator REPORT に `WEATHER ALERTS` KPI と `WEATHER AIRCRAFT` 行を表示する。採点減点は追加しない。既存の events.jsonl タイムライン（折りたたみ WEATHER ALERTS）は非変更。

## 背景・課題

### 現状

- 気象アラート差分は `events.jsonl` に記録され、Operator の生タイムラインで一覧できる。
- `GET /api/session/report` は操作・STCA/MSAW・採点のみ。気象のエピソード数・継続秒・ピーク強度は 1 GET では取れない。

### 課題（Problem Statement）

- 研究者が気象アラートの集計を JSONL から手計算する必要がある。
- REPORT に STCA/MSAW と同型の気象サマリが無い。

### なぜ今か（Motivation）

記録（spec-106）とタイムライン（spec-108）が main にある。MSAW と同型のエピソード再構成を加算するだけで、採点式を変えずにレポートを揃えられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API**: `weather` を常に返す（空はゼロ・`peakIntensity: null`・`aircraft: []`）。OpenAPI `required` には入れず加算互換。フィールドは `episodeCount` / `insideEpisodeCount` / `predictedOnlyEpisodeCount` / `totalAlertSeconds` / `insideSeconds` / `predictedSeconds` / `peakIntensity`（`MODERATE`|`HEAVY`|`EXTREME`|null）/ `aircraft[]`（callsign 昇順）。既存欄と `scoring` は不変。気象減点なし。
2. **D2 意味**: MSAW と同型の callsign 単位エピソード再構成。onset で開始、clear（`to` empty）でのみ終了、強度・トリガ変化は同一エピソード。終端 open は `simTimeSeconds` まで・`activeAtEnd`。dropped-start 規則も同一。エピソードは一度でも INSIDE なら inside、さもなくば predicted-only。peak は数えられたエピソード内の最高強度。
3. **D3 UI**: Operator REPORT（英語）。MSAW KPI の直後に `WEATHER ALERTS`、MSAW AIRCRAFT の直後に `WEATHER AIRCRAFT`。`weather` 欠如時は新 UI なし。既存タイムライン節は非変更。
4. **D4 品質**: Backend `spotlessCheck test`、Frontend `npm test` / lint / typecheck / knip / build / `api:check` / 変更行変異 0 Survived / 0 NoCoverage。新規コメント禁止。eslint / Stryker disable 禁止。`<input type="number">` 禁止。
5. **D5 文書**: 本 spec、`spec/spec.md`、ルート / Backend / Frontend README。

### 応答スキーマ（要約）

```
weather: {
  episodeCount, insideEpisodeCount, predictedOnlyEpisodeCount,
  totalAlertSeconds, insideSeconds, predictedSeconds,
  peakIntensity, aircraft: [WeatherAircraftReport…]
}
```

`WeatherAircraftReport`: 上記カウンタに加え `callsign` / `firstSimTimeSeconds` / `lastSimTimeSeconds` / `activeAtEnd`

### 非目標（Non-goals）

- `SessionRecorder` / `SessionEventJson` / events.jsonl 形式の変更
- `SessionScoringCalculator` への気象減点
- `sessionWeatherAlertSection.tsx` の変更

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Backend `./gradlew spotlessCheck test`、`OpenApiSnapshotTest` 更新済み
- [x] Frontend `npm test` / lint / typecheck / knip / build / `api:check` / `test:mutation:changed`
- [x] Operator 1440×900 スクリーンショット（REPORT 展開・WEATHER ALERTS KPI・ACTIVE 行）

---

## 影響範囲

- **Backend**: `SessionReport` / `SessionReportCalculator` / `SessionReportDto`、関連テスト、`openapi.json`
- **Frontend**: `api.generated.ts`、`sessionRecording.ts`、`sessionReportSection.tsx`、Jest
- **ドキュメント**: 本 spec、`spec/spec.md`、README 三本
- **触れない**: `SessionRecorder`、`SessionEventJson`、`SessionScoringCalculator`、`sessionWeatherAlertSection.tsx`
