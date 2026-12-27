# 同梱気象サンプルシナリオ（Frontend）— ロードマップ 6-3（spec-103 / sample-weather-scenario）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、気象セル API [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）、風プロファイル [20261227-wind-profile](../20261227-wind-profile/spec.md)（spec-89）、気象アラート [20261227-weather-alert](../20261227-weather-alert/spec.md)（spec-91）、段階スポーン同梱先例 [20261220-scheduled-scenario-spawn-ui](../20261220-scheduled-scenario-spawn-ui/spec.md)
- **リポジトリ配置**: `spec/20261227-sample-weather-scenario/spec.md`
- **前提 main**: `79564dbd07d423a2687ccae8e0e67aaa41853794`
- **スロット**: Frontend のみ。`Backend/**`・`spec/spec.md`・root `README.md`・生成型・Home カタログ UI は触らない（roadmap 行は後続）。

## 概要

`tokyo-approach-scenario.json` 交通をベースに、到着経路上の気象セルと高度別風プロファイルを載せた同梱 JSON を追加する。Home の START ボタンは増やさず、`BUNDLED_JSON_NOT_IN_CATALOG` に登録する。Backend 検証はローカルで `POST /api/scenario/load` と `GET /api/scenario/weather` を実行して確認する。

## 背景・課題

### 現状

- `weather.cells` / `weather.windProfile` とレーダー表示・風読出しはあるが、同梱 JSON に `weather` ブロックが無い。
- カタログ外同梱の先例は `tokyo-staggered-arrival.json`。

### 課題（Problem Statement）

- 気象セル・風プロファイル・`weatherAlert` を手元で再現するための標準サンプルが無い。

### なぜ今か（Motivation）

6-3 のセル API・風プロファイル・アラート表示が揃い、検証用バンドルが残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `Frontend/public/samples/tokyo-weather-scenario.json` を追加。Home カタログ外。`BUNDLED_JSON_NOT_IN_CATALOG` に `weather-cells-and-wind-profile-demo-not-on-home-catalog` で登録。
2. **D2**: 交通は `tokyo-approach-scenario.json` ベース。セル 2–3（強度混在・一部に base/top）。到着経路上に配置して `weatherAlert` が発火しうる。`windProfile` は 3–4 段の厳密昇順。
3. **D3**: Backend 制約に合う値。ローカル Java 21 で load → `GET /api/scenario/weather` が cells + windProfile を返すことを確認。
4. **D4**: Jest で `scenarioFromUnknown`・非空 cells/windProfile。カタログテストは加算のみ。mutation job green。新規コメントなし。
5. **D5**: 本 child spec + `Frontend/README.md` samples 節。`spec/spec.md`・root README・`Backend/**` は触らない。

### 検討した他案（Alternatives Considered）

- **Home に 6 本目ボタン**: 既存カタログ UX を崩すため不採用（staggered と同型）。
- **既存 tokyo-approach に weather を追記**: 天気なしシナリオのバイト互換・既定デモを変えないため別ファイル。

### トレードオフ（Trade-offs）

- **メリット**: 気象機能の手動検証が一ファイルで完結。Home UI 非変更。
- **デメリット**: 利用者は JSON アップロードで読む必要がある。

---

## 完了条件（Success Criteria）

- [x] `tokyo-weather-scenario.json`（cells + windProfile）と同梱除外登録
- [x] Jest（catalog 加算 + weather サンプル解析）
- [x] ローカル Backend load / weather GET 成功
- [x] Frontend ゲート / mutation（変更行）
- [x] child spec + Frontend README（roadmap 行は後続）

---

## 影響範囲

- **Frontend**: `public/samples/tokyo-weather-scenario.json`、`sampleScenarios.ts` / `.test.ts`、`Frontend/README.md`
- **spec**: 本ファイルのみ（`spec/spec.md` は後続）
- **触れない**: `Backend/**`、生成型、Home ボタン UI、root README、`.github`、`docker-compose.yml`

---

## 検証

- [x] `cd Frontend && npm test -- --testPathPattern=sampleScenarios`
- [x] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`（utility 変更行 Survived/NoCoverage = 0）
- [x] `cd Backend && ./gradlew test`（回帰・非変更）
- [x] ローカル `POST /api/scenario/load` + `GET /api/scenario/weather`
- [x] 1440×900 レーダースクショ（気象セル + 風プロファイル読出し）
