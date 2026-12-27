# セッション中の気象セル置換 API（Backend）— ロードマップ 6-3（spec-107 / weather-update-api）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、セル API [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）、気象アラート [20261227-weather-alert](../20261227-weather-alert/spec.md)（spec-91）、セッション気象記録 [20261227-session-weather-alert-recording](../20261227-session-weather-alert-recording/spec.md)（spec-106）
- **リポジトリ配置**: `spec/20261227-weather-update-api/spec.md`
- **前提 main**: `8b2b06bd6c39c1a5acc2c6c9d33a2bd49cf0c03a`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Frontend UI なし。

## 概要

セッション中に合成気象セルだけを差し替える `PUT /api/scenario/weather` を追加する。検証はシナリオ load の `weather.cells` と同型。成功時は GET と同じ `{ cellCount, cells, windProfile? }` を返す。風プロファイルは本エンドポイントでは変更しない。

## 背景・課題

### 現状

- セルは `POST /api/scenario/load` でのみ設定できる。
- `GET /api/scenario/weather` は読取専用。Frontend は 1 秒ポーリング済み。
- 訓練中にセルだけを差し替えるとシナリオ全体の load（機体クリア）が必要。

### 課題（Problem Statement）

- セッションを壊さずに気象セルだけを更新する API がない。

### なぜ今か（Motivation）

セル・アラート・セッション記録が揃い、読取ポーリングも既にある。PUT を加算すれば UI なしでも他クライアントや後続 UI が追従できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 範囲**: `PUT /api/scenario/weather`、ボディ `{ "cells": [ ...WeatherCellDto... ] }`。検証は load と同（最大 20、base≤top、半径・緯度経度・高度）。成功でセル置換し GET 同形を返す。`windProfile` キーは無視。空配列で全クリア。本 PR に Frontend UI なし。
2. **D2 設計**: `ScenarioController` で `weatherRequestSupport.prepare` を再利用（instance `uri=/api/scenario/weather`）。GET 応答組み立てを共有 private メソッド化。必須 `cells` の新リクエスト DTO（欠如は load 同形 400）。`@Schema` description なし。
3. **D3 互換**: POST load / GET weather / location `weatherAlert` / PUT を呼ばないシナリオは不変。PUT 後の `weatherAlert` と `WEATHER_ALERT_CHANGE` は新セルに追従（意図）。PUT は他 `/api/` 書き込み同様 `OPERATOR_INPUT`。OpenAPI は加算のみ。
4. **D4 テスト**: 置換、`[]` クリア、不正（cells 欠如・>20・base>top・radius 不正）で instance `/api/scenario/weather`、PUT 後も風プロファイル不変、GET 反映、後続 load でリセット、PUT 翌 tick の `WEATHER_ALERT_CHANGE`、operator input 記録。`./gradlew spotlessCheck test`。Frontend `npm test` / `build` / `api:check`。
5. **D5 ドキュメント**: 本 child spec、`spec/spec.md` の 6-3・changelog（spec-107 と spec-105 埋め戻し）、`Backend/README.md`・ルート README・`Frontend/README.md` のエンドポイント一覧。

### 検討した他案（Alternatives Considered）

- **load の weather だけ再送**: 機体クリアが伴うため不採用。
- **PATCH で部分更新**: 置換セマンティクスの方が検証・クライアントが単純。

### トレードオフ（Trade-offs）

- **メリット**: セッション継続のままセル差し替え。既存ポーリングが自動追従。
- **デメリット**: 風プロファイル更新は別経路（load）のまま。

### 非目標（Non-goals）

- Frontend UI、風プロファイルの PUT、機体運動への気象影響

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] PUT 置換・クリア・検証エラー・風不変・GET 反映・load リセット・アラート差分・OPERATOR_INPUT
- [x] OpenAPI / 生成型 / README / child spec / `spec/spec.md`（spec-105 埋め戻し含む）
- [x] `./gradlew spotlessCheck test`、Frontend `npm test` / `build` / `api:check`

---

## 影響範囲

- **Backend**: `ScenarioController`、新リクエスト DTO、`openapi.json`、統合テスト、README
- **Frontend**: `types/api.generated.ts` のみ（生成）、README エンドポイント行
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog、spec-105 埋め戻し）
- **触れない**: 既存 load / GET セマンティクス、Frontend UI、風プロファイル更新 API

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
