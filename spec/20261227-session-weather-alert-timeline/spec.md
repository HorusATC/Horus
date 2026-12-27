# セッション気象アラート・タイムライン（Frontend）— ロードマップ 6-3 / 5-2（spec-108 / session-weather-alert-timeline）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）・5-2（[#65](https://github.com/Futty93/Horus/issues/65)）、Backend 記録 [20261227-session-weather-alert-recording](../20261227-session-weather-alert-recording/spec.md)（spec-106）、気象アラート表示 [20261227-weather-alert-display](../20261227-weather-alert-display/spec.md)
- **リポジトリ配置**: `spec/20261227-session-weather-alert-timeline/spec.md`
- **前提 main**: `420696f674aa9aa77296c43b6a9a482dfcb87630`
- **スロット**: Frontend のみ。Backend / OpenAPI / `spec/spec.md` 行・ルート README は後続 docs PR。

## 概要

Operator の SESSION RECORDING パネルに折りたたみ **WEATHER ALERTS** を追加し、`GET /api/session/events.jsonl` の `WEATHER_ALERT_CHANGE` をファイル順で一覧する。レポート・採点・既存ダウンロードは不変。

## 背景・課題

### 現状

- Backend（spec-106）は `events.jsonl` に `WEATHER_ALERT_CHANGE`（`fromIntensity` / `fromTrigger` / `toIntensity` / `toTrigger`、欠如は null）を追記する。
- Frontend は JSONL をダウンロードするだけでパースせず、REPORT は STCA/MSAW 集計のみ。

### 課題（Problem Statement）

- 訓練セッションの振り返りで、気象アラートの onset / 強度・トリガ変化 / clear を Operator UI 上で時系列確認できない。

### なぜ今か（Motivation）

記録（spec-106）とレーダー表示（spec-92）が揃い、タイムライン UI だけが欠けている。REPORT と同型の折りたたみで安全に加算できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 範囲**: SESSION RECORDING 内、REPORT 直下の折りたたみ WEATHER ALERTS。ファイル順で sim 時刻・callsign・`INTENSITY/TRIGGER` の from → to（欠如は `—`）。展開時と既存 REFRESH でのみ取得。REPORT・採点・ダウンロードは非変更。
2. **D2 設計**: `fetchSessionEventsText`（既存 fetch/timeout パターン）、純粋パーサ `parseWeatherAlertChanges`（他 kind・不正行はスキップ）、`sessionWeatherAlertSection.tsx`。ボタンのみ（`<input type="number">` 禁止）。パネルの見た目・英語表記に合わせる。
3. **D3 振る舞い**: 既定は閉じたまま（既存パネル／REPORT／ダウンロードは現状どおり）。NO SESSION / 空一覧 / 失敗文言はパネル既存スタイル。
4. **D4 テスト**: Jest（パーサ: onset / 強度 / トリガ / clear / 他 kind / 不正行 / 空文。コンポーネント: 展開読込・空・NO SESSION・エラー・REFRESH）。既存 session テストは変更しない。変異ゲート緑。
5. **D5 ドキュメント**: 本 child spec と `Frontend/README.md` セッション節のみ。`spec/spec.md`・ルート README・`Backend/**` は触らない（後続 PR）。

### 検討した他案（Alternatives Considered）

- **REPORT に気象 KPI を足す**: 採点・集計契約を広げるため本スライスでは不採用（タイムラインのみ）。
- **常時ポーリング**: パネル summary ポーリングと二重化し不要。展開＋REFRESH で足りる。

### トレードオフ（Trade-offs）

- **メリット**: Backend 契約を変えず、閉じたままではバイト同一の UI 振る舞い。
- **デメリット**: エピソード集計や採点連動はしない（後続）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更、REPORT・採点への気象減点、新規ポーリング、`spec/spec.md` 行追加

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] パーサ・コンポーネント・fetch の Jest
- [x] `npm test` / lint / typecheck / build / format:check / knip / api:check
- [x] 変更行の変異テストが CI で緑（Stryker disable なし）
- [x] Backend / OpenAPI / `spec/spec.md` / ルート README 非変更

---

## 影響範囲

- **Frontend**: `utility/api/session.ts`、`utility/session/weatherAlertTimeline.ts`、`components/sessionWeatherAlertSection.tsx`、`sessionRecordingPanel.tsx`、テスト、`Frontend/README.md`
- **spec**: 本ファイルのみ
- **触れない**: `Backend/**`、`spec/spec.md`、ルート `README.md`、OpenAPI、REPORT／採点ロジック

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run build && npm run format:check && npm run knip && npm run api:check`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`（utility 100%、Stryker disable なし）
- [x] `cd Backend && ./gradlew test`（非変更の回帰・1005 passed / 1 skipped）
- [x] 1440×900 スクリーンショット（WEATHER ALERTS 展開・ANA101 / JAL512 行）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [20261227-session-weather-alert-recording](../20261227-session-weather-alert-recording/spec.md)
- [Frontend/README.md](../../Frontend/README.md) § セッション記録
