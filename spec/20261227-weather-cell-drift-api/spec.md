# 気象セルのドリフト API（Backend + OpenAPI）— ロードマップ 6-3（spec-117a）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D3・D5 Backend 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、気象セル API [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)、気象アラート [20261227-weather-alert](../20261227-weather-alert/spec.md)、更新 API [20261227-weather-update-api](../20261227-weather-update-api/spec.md)
- **リポジトリ配置**: `spec/20261227-weather-cell-drift-api/spec.md`
- **前提 main**: `5c4fa404ebe1c4dd86876e1e73b072795b0391b1`
- **スロット**: Backend + OpenAPI + 生成型のみ。Operator UI は後続 `weather-cell-drift-ui`。

## 概要

気象セルに任意の一定速度・真方位ドリフトを追加する。シミュレーション時刻の経過で中心が解析的に移る。ドリフト欄のないシナリオは従来どおり（キー省略・静止）。

## 背景・課題

### 現状

- `WeatherCell` / `WeatherCellDto` は位置・半径・強度・任意高度のみ。セルは固定。
- `WeatherAlertDetector` の 120 s `PREDICTED` は機体速度のみを使う。

### 課題（Problem Statement）

- 訓練シナリオでセルが動く表現ができない。
- 動くセルに対する予測進入が機体相対だけでは誤る。

### なぜ今か（Motivation）

セル API・アラート・Operator パネルが揃った。Backend 契約を先に固めてから UI を載せる。

---

## 方針

### 決定方針（Decision）— PdM D1–D3・D5（Backend）

1. **D1 API/DTO**: 任意 nullable `driftSpeedKt`（0..150 kt）と `driftHeadingDeg`（0..360 真方位・進行方向）。`@JsonInclude(NON_NULL)`。クロスフィールド検証は `WeatherRequestSupport.prepare`（speed>0 で heading 必須、heading ありで speed 必須）。`driftSpeedKt==0`＋heading は静止として許可。
2. **D2 時刻**: `ScenarioWeatherStore` が `elapsedSimSeconds` を保持。`SimulationTickScheduler.tick()` が `advance(simDelta)` を `nextStep` の直後・`recordTick` の前に呼ぶ。load / PUT の `replaceAll` で elapsed=0。`currentCells()` はアンカーから解析移流（`GeodeticUtils.offsetPointNm`、経度 wrap・sinLat clamp）。GET は移流後の lat/lon＋ドリフト欄（origin メタなし）。
3. **D3 警報**: ドリフト中は相対速度（機体 − セル）。静止（null または 0）は従来パス。TTL / 画面外削除なし。
4. **D5**: ストア・検出器・load/PUT・`ScenarioWeatherDriftIntegrationTest`・OpenAPI スナップショット。サンプル `tokyo-weather-scenario.json` は静止のまま。

### 検討した他案（Alternatives Considered）

- **SessionRecorder の sim 時刻に依存**: セッション非活性・1 tick 遅れ・循環依存のため不採用。
- **累積ステップ移流**: 解析移流で誤差なし。

### トレードオフ（Trade-offs）

- **メリット**: 加算のみで静止シナリオ互換。警報が相対運動に追従。
- **デメリット**: Operator 入力 UI は別 PR。

### 非目標（Non-goals）

- Frontend コンポーネント / `weather.ts` 手編集 / パネル nits
- セルの機体運動への力学影響、TTL、画面外自動削除

---

## 完了条件（Success Criteria）

- [x] 任意ドリフト欄；省略時は JSON キーなしで従来互換
- [x] sim tick で移流；pause 凍結；load/PUT でアンカー再設定
- [x] 相対速度の `PREDICTED`；静止回帰
- [x] OpenAPI / 生成型 / README / Backend テスト

---

## 影響範囲

- **Backend**: `WeatherCell` / `WeatherCellDto` / `WeatherRequestSupport` / `ScenarioWeatherStore` / `SimulationTickScheduler` / `WeatherAlertDetector` / `GeodeticUtils.offsetPointNm` / `ScenarioController` 応答写像 / テスト / `openapi.json`
- **Frontend**: `types/api.generated.ts` のみ
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート README、`Backend/README.md`、`Frontend/README.md`（API 注記）
- **触れない**: Operator UI、`utility/api/weather.ts`、サンプルシナリオ本文、Frontend コンポーネント

---

## 検証

- [x] `cd Backend && ./gradlew test`（関連スイート＋全体）
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
