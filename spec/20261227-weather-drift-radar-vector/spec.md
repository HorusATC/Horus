# Weather drift radar vector（Frontend）— ロードマップ 6-3（spec-119 / weather-drift-radar-vector）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、ドリフト API [20261227-weather-cell-drift-api](../20261227-weather-cell-drift-api/spec.md)（spec-117a）、レーダー層 [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)（spec-87）
- **リポジトリ配置**: `spec/20261227-weather-drift-radar-vector/spec.md`
- **前提 main**: `c8c6b41a9a2814f65b75a4ef07d1adffb7dfb037`
- **スロット**: Frontend のみ。Backend / OpenAPI / `api.generated.ts` 非変更。並行レーン spec-120（weather alert banner）のファイルは触れない。

## 概要

`GET /api/scenario/weather` が返す `driftSpeedKt` / `driftHeadingDeg` をレーダー上の 5 分予報ベクター（破線予報円・矢印・`HHH/SS` タグ）として描く Frontend のみのスライス。静止セルは既存描画パスのまま。

## 背景・課題

### 現状

- Backend はセル中心の移流とドリフト欄を配信済み（spec-117a）。
- `weatherLayer.ts` は強度色の静的円のみを描く。

### 課題（Problem Statement）

- ドリフト中のセルの進行方向・速さがレーダー上で読めない。

### なぜ今か（Motivation）

ドリフト API と生成型が main に入り、描画だけを Frontend で閉じられる。

---

## 方針

### 決定方針（Decision）

1. **D1 API 非変更**: セルは `driftSpeedKt` が有限かつ >0 かつ `driftHeadingDeg` が有限のときのみドリフト。静止は既存パスのまま。
2. **D2 純ヘルパー**: `Frontend/utility/radar/weatherDriftVector.ts`。固定 5 分予報 `displacementNm = driftSpeedKt * 5 / 60` を `nmToCanvasRadiusPx` で換算（キャンバス端クランプなし）。真方位: `endX = x + len*sin(rad)`、`endY = y - len*cos(rad)`。矢印翼は長さ ≥6 px のときのみ ±150°・7 px。タグは `HHH/SS`（方位 000..359 ゼロ埋め / 整数 kt）。
3. **D3 描画**: `weatherLayer.ts` で既存 `enabled` / 高度帯ガードのあと、予報円（破線 `[4,4]`・alpha 0.65）→ シャフト 1.5 px + 矢印（alpha 0.95）→ 10 px monospace タグ（`endX+6, endY`）。強度色。トグル追加なし。
4. **D4 コメントなし**: 新規コメント禁止。Jest は `weatherDriftVector.test.ts` / `weatherLayer.test.ts`。変異 0 Survived/NoCoverage。
5. **D5 Docs**: 本 spec、`spec/spec.md`、`Frontend/README.md`、ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **UI トグル**: 訓練視認性のため常時表示。トグル追加はスコープ外。
- **Backend 側の予報点計算**: API 非変更の決定に反する。

### トレードオフ（Trade-offs）

- **メリット**: 静止シナリオは画素互換のままドリフト視認が可能。
- **デメリット**: 5 分固定・キャンバス端クランプなしのため、遠距離・高速では端外に描画され得る。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型変更、警報バナー、ドリフト入力 UI、機体力学影響

---

## 完了条件（Success Criteria）

- [x] ドリフト判定・5 分予報幾何・タグ整形の純関数
- [x] 静止パス非変更・ドリフト描画・enabled / 高度帯ガード
- [x] Frontend `npm test` / `lint` / `build` / `test:mutation:changed`
- [x] 1440×900 `/controller`（または `/operator`）スクリーンショット（ドリフト＋静止）

---

## 影響範囲

- **Frontend**: `weatherDriftVector.ts`、`layers/weatherLayer.ts`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: Backend、OpenAPI、`api.generated.ts`、weather alert banner 関連（spec-120）

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] Backend / OpenAPI 非変更
