# Weather radar layer (Frontend slice 1)

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親 spec**: [spec/spec.md 6-3](../spec.md)
- **Roadmap**: 6-3 気象レーダー / Issue [#70](https://github.com/HorusATC/Horus/issues/70)
- **姉妹**: Backend weather API（spec-86、並行）

## 概要

シナリオ定義のストームセルをレーダーへ描画する Frontend スライス 1。spec-85 のレイヤーレジストリに `weather` レイヤーを差し込み、`GET /api/scenario/weather` をマウント時に一度だけ取得する。Backend 未着でも 404／ネットワーク／不正ボディは空セルとして扱い、天気なしシナリオの見た目は現状と同一にする。

## 背景・課題

### 現状

- RadarCanvas は順序付きレイヤーレジストリ（spec-85）を持つが、気象オーバーレイはない。
- 気象 API（spec-86）は並行実装。生成型への手編集は禁止。

### 課題（Problem Statement）

- 訓練シナリオの降水セルをレーダー上で視認できない。
- Backend 前後で UI が壊れない取得・描画経路が必要。

### なぜ今か（Motivation）

- ロードマップ 6-3 の Frontend 先行スライス。レイヤー差し込み口（T-9）が揃った直後。

---

## 方針

### 決定方針（Decision）

**D1 Fetch**

- レーダーマウント時に一度だけ `GET /api/scenario/weather`。
- ポーリング追加なし。セルは ref に保持し描画スナップショットへ写す。
- `backendRewrites.mjs` の PASS_THROUGH に `["/api/scenario/weather"]`。
- 厳格パーサは `utility/api/weather.ts`（`scheduledSpawns` と同型）。`api.generated.ts` は手編集しない。

**D2 Layer**

- `RadarDrawLayerId` に `"weather"`。`RadarDrawSnapshot` に `weatherCells` / `weatherDisplayEnabled`。
- レジストリ順: `map` と `rangeRings` の間。
- 塗り円（alpha ≈ 0.35）＋細い輪郭。色: LIGHT `#2ea043` / MODERATE `#d29922` / HEAVY `#f85149` / EXTREME `#bc8cff`。
- 投影: `CoordinateManager.calculateCanvasCoordinates` と `nmToCanvasRadiusPx`。`ctx.save` / `restore`。

**D3 Toggle**

- `weatherDisplaySettingContext` / `weatherDisplaySetting`（方位目盛と同型）。レーダー表示パネルへ。既定 ON・非永続。

**D4 Compatibility**

- 天気なし（空セルまたはトグル OFF）は現状と画素同一。既存ポーリング・他レイヤー不変。`parseScenarioJson` の `weather` 検証は対象外。

### 検討した他案（Alternatives Considered）

- **案 A**: 生成型を手編集して DTO を共有。採用しない理由: 契約固定はローカルパーサで先行可能。
- **案 B**: 位置ポーリングに相乗り。採用しない理由: 気象はシナリオ静的・マウント一回で足りる。

### トレードオフ（Trade-offs）

- **メリット**: Backend 前後で UI が壊れない。レイヤー追加がレジストリ 1 行。
- **デメリット / 受容する制約**: シナリオ途中の気象変化は非対応（後続）。高度帯による表示フィルタは未実装。

---

## 完了条件（Success Criteria）

- [x] パーサ・レイヤー・レジストリ順・rewrites・トグルの Jest
- [x] utility/** 変異: Survived / NoCoverage = 0
- [x] knip clean（ignore なし）
- [x] Controller 1440×900 で複数強度セルとトグルが見えるスクショ
- [x] `api.generated.ts` / `openapi.json` / `Backend/**` 非変更

---

## 影響範囲

- **Frontend utility/api**: `weather.ts`、`backendRewrites.mjs`
- **Frontend utility/radar**: `drawContext`、`layerRegistry`、`layers/weatherLayer`
- **Frontend context / components / app**: 表示トグル、RadarCanvas 取得、Controller/Operator provider
- **Docs**: 本 spec、`spec/spec.md` 履歴、`Frontend/README.md`

---

## 実装計画

### Phase 1

1. ローカルパーサ + rewrite
2. weather レイヤー + レジストリ挿入
3. トグル Context/UI + ページ配線
4. RadarCanvas マウント取得 → snapshot
5. テスト・スクショ・ドキュメント

---

## 検証

- [x] `npm test` / typecheck / lint / format:check / knip / build
- [x] `npm run test:mutation:changed`
- [x] 手動: Controller でモック weather 応答を描画確認

---

## 未解決事項（Unresolved Questions）

- Backend spec-86 マージ後の OpenAPI 同期（rewrite テストは openapi 有無に追従）
- 動的更新（ポーリング）は [20261227-weather-refresh](../20261227-weather-refresh/spec.md)（spec-90）
- 高度帯フィルタは後続スライス

---

## 関連ドキュメント

- [spec/spec.md 6-3](../spec.md)
- [20261227-radar-canvas-layers](../20261227-radar-canvas-layers/spec.md)（spec-85）
- Issue [#70](https://github.com/HorusATC/Horus/issues/70)
