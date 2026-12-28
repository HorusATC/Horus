# Operator SESSION RECORDING: INSTRUCTIONS & ALERTS タイムライン（Frontend）— ロードマップ 5-2 / 5-3（spec-134 / session-action-timeline）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-2（[#65](https://github.com/Futty93/Horus/issues/65)）・5-3（[#66](https://github.com/HorusATC/Horus/issues/66)）、気象アラート・タイムライン [20261227-session-weather-alert-timeline](../20261227-session-weather-alert-timeline/spec.md)（spec-108）、気象変更タイムライン [20261228-weather-change-timeline](../20261228-weather-change-timeline/spec.md)（spec-131）
- **リポジトリ配置**: `spec/20261228-session-action-timeline/spec.md`
- **前提 main**: `97be6a14733e3c48c58e3229ac6bc820410decf2`
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator の SESSION RECORDING パネルに折りたたみ **INSTRUCTIONS & ALERTS** を追加し、既存 `events.jsonl` の管制・運用指示（`OPERATOR_INPUT`）と STCA/MSAW 変化（`CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE`）をファイル順で一覧する。気象系は WEATHER ALERTS / WEATHER CHANGES に任せ、本節では除外する。

## 背景・課題

### 現状

- Backend は指示・警報を `events.jsonl` に記録済み（`OperatorInputRecordingFilter` / `SessionRecorder`）。
- Frontend は REPORT の件数と気象タイムラインのみで、教官が「この衝突の前にどの指示があったか」を UI 上で追えない。

### 課題（Problem Statement）

- 訓練振り返りで指示と STCA/MSAW の時系列を Operator UI から確認できず、生 JSONL のダウンロードが必要になる。

### なぜ今か（Motivation）

記録は揃っており、Frontend の派生タイムラインだけで足りる。気象タイムライン（spec-108 / spec-131）と同型の折りたたみで加算できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Data**: Backend / OpenAPI 非変更。既存 `fetchSessionEventsText` を用いる（共有取得がある場合はそれを再利用し、節ごとの二重取得はしない）。含める: 機体指示（control / direct / hold / final / go-around / depart / tower handoff / altitude constraint / procedure / flight plan / clearance memo / squawk / emergency / sector handoff）、ATIS、auto-spawn start/stop、simulation start/pause/speed、および全 `CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE`。除外: 気象アラートと weather / wind-profile / scenario-load の `OPERATOR_INPUT`。並びは記録順。
2. **D2 UI**: 気象節の後に折りたたみ **INSTRUCTIONS & ALERTS**（既定は閉じる）。展開時読込・`REFRESH`・WEATHER ALERTS と同スタイル。行は `simTime callsign summary`（英語）。非 2xx は `FAILED <status>`。件数行（instructions / failed / alerts）。空は `NO INSTRUCTIONS OR ALERTS.`
3. **D3 Edge**: 空・非 JSON・truncated はアクション名のみ。未知 path・読めない行はスキップ。MSAW null 側は `—`。NO SESSION / 取得失敗文言は WEATHER ALERTS と同文。REPORT・既存ダウンロードは非変更。
4. **D4 Tests**: Jest（パーサ: 各 endpoint 要約・除外・FAILED・fallback・警報整形・順序。コンポーネント: 既定閉じ・展開・空・NO SESSION・失敗・REFRESH）。スクリーンショット 1440×900。
5. **D5 Docs**: 本 child spec、`spec/spec.md` 5-2/5-3 行＋変更履歴、`README.md` / `Frontend/README.md`、`/help` の `help.session` に一文（ja/en）。

### 検討した他案（Alternatives Considered）

- **専用 Backend イベント kind**: 契約変更が不要なため不採用。
- **REPORT への行展開**: 集計契約を広げずタイムライン節で足りるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存記録のみで教官向けの指示・警報時系列を加算。閉じたままでは UI 取得が増えない。
- **デメリット**: body truncation 時は詳細要約不可（アクション名のみ）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更、REPORT・採点連動、気象指示の再掲、新規ポーリング

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] パーサ・コンポーネントの Jest
- [x] Frontend `npm test` / lint / typecheck / knip / format:check / build
- [x] Backend `./gradlew test`（非変更の回帰）
- [x] 1440×900 スクリーンショット（指示・FAILED・STCA 行）

---

## 影響範囲

- **Frontend**: `utility/session/sessionActionTimeline.ts`、`components/sessionActionTimelineSection.tsx`、`sessionRecordingPanel.tsx`（最小挿入）、テスト、`Frontend/README.md`、`utility/i18n/messages.ts`（help.session）
- **spec**: 本ファイル、`spec/spec.md`
- **README**: ルート `README.md`
- **触れない**: `Backend/**`、OpenAPI、生成型、REPORT／採点ロジック、気象パーサ本体

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run format:check && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] `cd Backend && ./gradlew test`
- [x] Operator 実スタック（モック Backend）で INSTRUCTIONS & ALERTS を展開し撮影

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [20261227-session-weather-alert-timeline](../20261227-session-weather-alert-timeline/spec.md)
- [20261228-weather-change-timeline](../20261228-weather-change-timeline/spec.md)
- [Frontend/README.md](../../Frontend/README.md) § セッション記録
