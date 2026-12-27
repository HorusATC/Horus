# セッション気象アラート記録（Backend）— ロードマップ 6-3 / 5-2（spec-106 / session-weather-alert-recording）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）・5-2（[#65](https://github.com/Futty93/Horus/issues/65)）、気象アラート [20261227-weather-alert](../20261227-weather-alert/spec.md)（spec-91）、セッション記録 [20261206-session-recording](../20261206-session-recording/spec.md)
- **リポジトリ配置**: `spec/20261227-session-weather-alert-recording/spec.md`
- **前提 main**: `d9ffdc5b993b953280b01445070a696f88498e2e`
- **スロット**: Backend のみ。Frontend は並行レーンのため触らない。

## 概要

機体の気象アラート状態（強度・トリガ）が変わったとき、セッション `events.jsonl` に `WEATHER_ALERT_CHANGE` を追記する。MSAW 差分と同じ tick 差分パターン。レポート／採点／既存イベント行は不変。セルなしシナリオは新規イベントを出さない。

## 背景・課題

### 現状

- `WeatherAlertDetector` が位置 API 向けに `weatherAlert` を計算する（spec-91）。
- `SessionRecorder` は STCA / MSAW の変化だけを JSONL に残す。気象アラートはセッションに残らない。

### 課題（Problem Statement）

- 訓練セッションの振り返りで、セル進入・強度変化・解除の時刻を再構成できない。

### なぜ今か（Motivation）

位置アラート（spec-91）と表示（spec-92）が揃い、記録だけが欠けている。MSAW 記録のコピーで安全に加算できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 範囲**: `WEATHER_ALERT_CHANGE` を onset / intensity・trigger 変化 / clear で記録。`/summary`・`/report`・採点・Frontend は変更しない。
2. **D2 設計**: `WeatherAlertChange(simTime, wallTime, callsign, from, to)`（`from`/`to` は `(intensity, trigger)` または欠如）。`WeatherAlertDetector` を `SessionRecorder` に注入。1 tick 1 機 1 検出、MSAW 差分の直後に callsign 順で emit。状態クリアは MSAW と同じ（scenario load / `startSession`）。JSON は `kind=WEATHER_ALERT_CHANGE`、`fromIntensity` / `fromTrigger` / `toIntensity` / `toTrigger`（欠如は null）。`SessionRecordingConfig` で配線。
3. **D3 互換**: 既存イベント行・`tracks.csv`・`/summary`・`/report` は同一 run でバイト同一。セルなしは新規イベントなし。`Backend/openapi.json` バイト同一（`events.jsonl` は string）。
4. **D4 テスト**: recorder 単体（onset / intensity / trigger / clear / callsign 順 / reset）、JSON シリアライズ、allowed kinds 拡張、tokyo-weather 相当セルでの HEAVY INSIDE onset 統合。既存 `new SessionRecorder(...)` を更新。`./gradlew spotlessCheck test`。
5. **D5 ドキュメント**: 本 child spec、`spec/spec.md` の 6-3・5-2 行と changelog、`Backend/README.md` セッション節、ルート README（イベント種類に触れる場合）。

### 検討した他案（Alternatives Considered）

- **tracks.csv に weather 列を足す**: 既存 CSV 互換を壊すため不採用。
- **採点に気象減点を入れる**: 本スライスの非目標（レポート不変）。

### トレードオフ（Trade-offs）

- **メリット**: 気象進入の時系列が JSONL だけで再現できる。採点・OpenAPI を触らない。
- **デメリット**: レポート UI は気象エピソードをまだ集計しない（後続）。

### 非目標（Non-goals）

- Frontend 変更、OpenAPI スキーマ拡張、採点ルール変更、機体運動への気象影響

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] recorder 単体・JSON シリアライズ・controller allowed kinds・JAL512 相当統合
- [x] `./gradlew spotlessCheck test`
- [x] openapi.json 非変更・Frontend 非変更

---

## 影響範囲

- **Backend**: `WeatherAlertChange`、`SessionEvent`、`SessionRecorder`、`SessionEventJson`、`SessionRecordingConfig`、テスト、README
- **spec**: 本ファイル、`spec/spec.md`
- **触れない**: `Frontend/**`、採点計算機の集計対象、OpenAPI 再生成、機体運動

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `git diff --stat origin/main -- Frontend` が空（本ブランチの意図）
- [x] `Backend/openapi.json` 非変更
