# Flight Plan Setup 経路プレビュー気象セル描画（Frontend）— ロードマップ 6-3（spec-128 / fps-weather-preview）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、FPS 気象オーサリング [20261227-fps-weather-authoring](../20261227-fps-weather-authoring/spec.md)（spec-126）、レーダー気象レイヤー [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)、ドリフト予報ベクター [20261227-weather-drift-radar-vector](../20261227-weather-drift-radar-vector/spec.md)
- **リポジトリ配置**: `spec/20261228-fps-weather-preview/spec.md`
- **前提 main**: `635785ea5d5e0b56e09161a8ba4bdfdb9ba69bd3`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型非変更。並行 PR（spec-127 live wind profile）の Operator / Backend 面には触れない。

## 概要

Flight Plan Setup（`/flight-plan-setup`）の経路プレビュー地図に、シナリオへ保存済みの `weather.cells` をレーダーと同色・同スタイルの円として重ね描きする。ドリフト付きセルには 5 分予報矢印と `HHH/SS` タグも出す。表示のみで、ポインタ操作（経路ピック・初期位置ドラッグ）はセル上でも従来どおり。

## 背景・課題

### 現状

- spec-126 で WEATHER オーサリングは入ったが、プレビュー地図へのセル描画は意図的に後回し。
- 教官は緯度・経度をプレビューなしで入力している。

### 課題（Problem Statement）

- 保存済みセルが経路・初期位置とどう重なるか、プレビュー地図で確認できない。

### なぜ今か（Motivation）

オーサリング UI とレーダー描画ヘルパーが揃っている。Frontend だけでプレビューを閉じられる。

---

## 方針

### 決定方針（Decision）

1. **データ（D1）**: Backend / OpenAPI / `api.generated.ts` 非変更。入力は `page.tsx` が持つ `scenario.weather?.cells` を `RoutePreviewMap` の任意 prop で渡す。欠如・空は今日と同じ描画呼び出し。
2. **UI（D2）**: 各セルはレーダーと同色・同塗り／輪郭の塗り円。半径は `radiusNm` をプレビュー縮尺で換算。ドリフト中（`driftSpeedKt > 0` かつ heading）はレーダーヘルパー再利用の 5 分予報矢印と `HHH/SS`。セルは経路・フィックス・機体マーカーの下。高度帯は無視（全セル表示）。トグル・凡例なし。ポインタ挙動は不変。
3. **エッジ（D3）**: 描画対象は保存済み `scenario.weather` のみ（エディタ下書きは出さない）。非有限の座標／半径はスキップして投げない。域外はクリップ。Import/Export JSON 非変更。
4. **テスト（D4）**: Jest。無 weather は描画呼び出し同一。複数セルは色・半径つき arc。ドリフトは矢印あり／静止はなし。描画順はセルが経路・機体より前。セル内クリックでも経路ピック。page が保存セルを渡し、WEATHER 編集／import 後に再描画。
5. **Docs（D5）**: 本 spec・`spec/spec.md`（6-3 / #70）・README 一行・1440×900 スクリーンショット。

### 検討した他案（Alternatives Considered）

- **レーダー `drawWeatherCells` をそのまま呼ぶ**: プレビューは `toCanvas` 縮尺とキャンバスサイズが異なり、高度帯フィルタも不要。専用描画＋スタイル／ドリフトヘルパー再利用の方が安全。
- **トグル／凡例**: オーサリング確認用途では常時表示で足りる。

### トレードオフ（Trade-offs）

- **メリット**: 緯度経度の位置関係をプレビューで確認できる。
- **デメリット**: 高度帯フィルタはプレビューに無い（意図的）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型変更
- Operator / ライブ風プロファイル（spec-127）
- Import/Export やエディタ下書きのプレビュー反映
- ポインタヒットテストの変更

---

## 完了条件（Success Criteria）

- [x] 保存済み cells をプレビューに塗り円で描画（レーダー色・塗りスタイル）
- [x] ドリフトセルに 5 分予報矢印と `HHH/SS`
- [x] 無 weather / 空は従来と同一描画
- [x] セルは経路・マーカーより下。ポインタは従来どおり
- [x] Jest（RoutePreviewMap / page）と Frontend format/lint/typecheck/knip/test/build、Backend `./gradlew test`
- [x] 1440×900 スクリーンショット（tokyo-weather-scenario・ドリフト矢印見える）

---

## 影響範囲

- **Frontend**: `RoutePreviewMap.tsx`、`routePreviewWeatherDraw.ts`、`page.tsx`（cells 受け渡し）、テスト、`weatherLayer.ts`（ドリフト描画の export のみ、挙動非変更）
- **spec / README**: 本ファイル、`spec/spec.md`、`README.md`、`Frontend/README.md`
- **触れない**: Backend、OpenAPI、`api.generated.ts`、`Frontend/app/operator/**`、`Frontend/utility/api/scenarioWindProfile.ts`、WIND PROFILE パネル本体

---

## 検証

- [x] `cd Frontend && npm run format:check && npm run lint && npm run typecheck && npm run knip && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] スクリーンショット目視
