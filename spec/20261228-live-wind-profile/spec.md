# セッション中の高度別風プロファイル置換（Backend + Operator UI）— ロードマップ 6-1 / 6-3（spec-127）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-1・6-3、高度別風 [20261227-wind-profile](../20261227-wind-profile/spec.md)（spec-89）、気象セル置換 [20261227-weather-update-api](../20261227-weather-update-api/spec.md)（spec-107）、読取表示 [20261227-wind-profile-readout](../20261227-wind-profile-readout/spec.md)（spec-100）、Operator WEATHER CELLS [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）
- **リポジトリ配置**: `spec/20261228-live-wind-profile/spec.md`
- **前提 main**: `635785ea5d5e0b56e09161a8ba4bdfdb9ba69bd3`
- **スロット**: Backend API + OpenAPI + Frontend Operator パネル。既存 weather PUT / load は非破壊。

## 概要

セッション中に高度別風プロファイルだけを差し替える `GET`/`PUT /api/scenario/wind-profile` を追加し、Operator に WIND PROFILE パネル（ADD / EDIT / REMOVE + APPLY）を置く。次 tick から既存のプロファイル消費経路に効く。シナリオ再 load は不要。

## 背景・課題

### 現状

- 風プロファイルはシナリオ load でのみ設定できる。
- `PUT /api/scenario/weather` はセルのみ置換し、プロファイルは触らない。
- プロファイル変更にはシナリオ再 load が必要で、機体とセッションがリセットされる。

### 課題（Problem Statement）

- セッションを壊さずに高度別風だけを更新する API / UI がない。

### なぜ今か（Motivation）

WindField・load 検証・読取ポーリング・WEATHER CELLS パネルが揃った。加算の PUT と Operator パネルで中盤調整ができる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API**: `PUT /api/scenario/wind-profile` ボディ `{ "levels": [ { altitudeFt, directionDeg, speedKt }, ... ] }`（load と同形フィールド）。応答 200 は格納プロファイルを `{ "levels": [...] }` で返す。専用 `GET /api/scenario/wind-profile` も同形。検証は load と同（最大 10・高度厳密昇順・方位 1..360・速度 0..99・高度 0..60000）。400 は weather PUT と同じ問題形（`VALIDATION_ERROR` または `{success:false,message}`）。空配列でクリア。既存エンドポイント・weather PUT・load はバイト互換。セッション有無は weather PUT と同様に問わない。
2. **D2 Effect**: 次シミュレーション tick から既存消費経路（対地速度・トラック・表示）に効く。遡及なし。セッション記録は既存の `/api/` 書き込み `OPERATOR_INPUT` に加算されるだけ（専用イベントは追加しない）。
3. **D3 OpenAPI**: `UPDATE_OPENAPI=1` で `Backend/openapi.json` 更新、Frontend 生成型を既存 script で再生成。`npm run api:check` 緑。`@Schema` description なし。
4. **D4 Frontend**: Operator WIND PROFILE パネル（英語ラベル）。レベル一覧に ADD / EDIT（インライン）/ REMOVE と APPLY（全リスト送信）。数値は `type="text"` + `inputMode` のみ。行 React key は編集値に依存しない安定 ID。編集中に前方行を消しても editor は編集中行に残る。APPLY 前に現行プロファイルを再 GET；失敗時は送らない。ADD / REMOVE / SAVE の未適用変更は APPLY 成功まで 1 s ポールで上書きしない。インライン editor 表示中は APPLY を無効化し、ポール結果の適用可否は解決時点で判定する。読取専用 WIND PROFILE 表示は既存 1 s weather ポールのまま。検証境界は共有定数を再利用。Frontend の `/api/scenario/wind-profile` は既存 rewrite で Backend へ転送する。
5. **D5 Docs**: 本 child spec、`spec/spec.md` 行と changelog、ルート / Backend / Frontend README。Playwright 1440×900 の Operator スクリーンショット（パネルに ≥2 レベル＋インライン editor、Backend mock）を artifacts に保存。

### 検討した他案（Alternatives Considered）

- **weather PUT に windProfile を載せる**: 既存「風は変更しない」契約を壊すため不採用。
- **シナリオ再 load**: 機体・セッションが消えるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: セッション継続のまま高度別風を差し替え。読取ポールが自動追従。
- **デメリット**: 水平シアー・突風なし。専用レポート KPI は増やさない。

### 非目標（Non-goals）

- ATIS 地表風との同期、気象セルの機体影響、リアルタイムフィード

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Backend 成功・各検証失敗・空クリア・weather PUT / load 不変・次 tick で GS 変化
- [x] Frontend パネル（add/edit/remove・整列・検証・再読取失敗・ポール中編集・前方行削除）と API クライアント
- [x] OpenAPI / 生成型 / README / child spec / `spec/spec.md`
- [x] スクリーンショット

---

## 影響範囲

- **Backend**: `ScenarioController`、風プロファイル要求/応答 DTO、`WeatherRequestSupport`、openapi、統合テスト、README
- **Frontend**: WIND PROFILE パネル、API クライアント、生成型、Operator 配置、README
- **spec**: 本ファイル、`spec/spec.md`（6-1・6-3・changelog）
- **触れない**: weather PUT の風非変更契約、load セマンティクス、読取専用 readout のポール経路

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
