# Operator SESSION RECORDING: WEATHER CHANGES タイムライン（Frontend）— ロードマップ 6-3 / 5-2（spec-131 / weather-change-timeline）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）・5-2（[#65](https://github.com/Futty93/Horus/issues/65)）、気象アラート・タイムライン [20261227-session-weather-alert-timeline](../20261227-session-weather-alert-timeline/spec.md)（spec-108）、ライブ風プロファイル [20261228-live-wind-profile](../20261228-live-wind-profile/spec.md)（spec-127）、気象セル置換 [20261227-weather-update-api](../20261227-weather-update-api/spec.md)（spec-107）
- **リポジトリ配置**: `spec/20261228-weather-change-timeline/spec.md`
- **前提 main**: `88acce4258f4a91bfe8830b9ca796b163826c05e`
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator の SESSION RECORDING パネルに折りたたみ **WEATHER CHANGES** を追加し、既存 `events.jsonl` の成功した `OPERATOR_INPUT`（`PUT /api/scenario/weather`・`PUT /api/scenario/wind-profile`・`POST /api/scenario/load`）から気象変更の時系列を一覧する。WEATHER ALERTS と同一の events 取得結果を共有する。

## 背景・課題

### 現状

- Backend の `OperatorInputRecordingFilter` は `/api/` 配下の POST/PUT/PATCH/DELETE を `OPERATOR_INPUT` として記録する。
- Frontend は WEATHER ALERTS で `WEATHER_ALERT_CHANGE` を一覧するが、教官がセッション中に気象セル／風プロファイル／シナリオ load をいつ変えたかは見えない。

### 課題（Problem Statement）

- 訓練振り返りで、気象変更の時刻・種別・要約を Operator UI 上で確認できない。

### なぜ今か（Motivation）

気象セル PUT・風プロファイル PUT・シナリオ load の記録は既にあり、Frontend の派生タイムラインだけで足りる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API & data**: Backend / OpenAPI 非変更。成功（2xx）の `PUT /api/scenario/weather`・`PUT /api/scenario/wind-profile`・`POST /api/scenario/load` を `OPERATOR_INPUT` から派生。WEATHER ALERTS と同一の `fetchSessionEventsText` 結果を共有し、二重取得ループを置かない。
2. **D2 UI**: SESSION RECORDING 内、WEATHER ALERTS の隣に折りたたみ **WEATHER CHANGES**（英語）。各行は sim 時刻・kind（`CELLS` / `WIND PROFILE` / `SCENARIO LOAD`）・要約（cells 件数 / levels 件数・`"0 levels"` はクリア / load は weather ブロックがあれば cell・level 件数、なければ `no weather`）。並びはアラート・タイムラインと同じ（ファイル順）。空表示はアラート節と同型。非 2xx は載せない。
3. **D3 Edge**: `bodyTruncated` または body 不正は行を出し要約 `details unavailable`（throw しない）。未知フィールド無視。一覧 cap はアラート節に合わせる（現状は全件）。
4. **D4 Tests & style**: `Frontend/utility/session/weatherChangeTimeline.ts` の Jest（各 kind・非 2xx・truncated/不正・順序）とセクションのコンポーネントテスト。新規コメント禁止。Frontend 全ゲート。Stryker は CI に任せる。
5. **D5 Docs**: 本 child spec、`spec/spec.md` 6-3 行＋変更履歴、`Frontend/README.md`、ルート `README.md`（セッション節）。

### 検討した他案（Alternatives Considered）

- **専用 Backend イベント kind**: 契約変更が不要なため不採用。
- **WEATHER CHANGES 単独の events ポール**: アラート節と二重化するため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存記録のみで教官向けタイムラインを加算。閉じたままでは UI 取得が増えない。
- **デメリット**: load の weather 要約は request body 依存（truncation 時は詳細不可）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更、REPORT・採点連動、新規ポーリング、非 2xx の失敗一覧

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] パーサ・コンポーネントの Jest
- [x] Frontend `npm test` / lint / typecheck / knip / format:check / build
- [x] Backend `./gradlew test`（非変更の回帰）
- [x] 1440×900 スクリーンショット（CELLS と WIND PROFILE 行）

---

## 影響範囲

- **Frontend**: `utility/session/weatherChangeTimeline.ts`、`components/sessionWeatherChangeSection.tsx`、`sessionWeatherEventsSections.tsx`（共有取得）、`sessionWeatherAlertSection.tsx`（表示責務へ分割）、`sessionRecordingPanel.tsx`、テスト、`Frontend/README.md`
- **spec**: 本ファイル、`spec/spec.md`
- **README**: ルート `README.md`
- **触れない**: `Backend/**`、OpenAPI、`Frontend/utility/i18n/messages.ts`、Home / `/help`、CI/mutation スクリプト

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run format:check && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] Operator 実スタックで気象セル PUT と wind-profile PUT を行い、SESSION RECORDING の WEATHER CHANGES を撮影

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [20261227-session-weather-alert-timeline](../20261227-session-weather-alert-timeline/spec.md)
- [20261228-live-wind-profile](../20261228-live-wind-profile/spec.md)
- [Frontend/README.md](../../Frontend/README.md) § セッション記録
