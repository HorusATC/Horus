# 気象セル進入アラート表示（Frontend）— ロードマップ 6-3（spec-92 / weather-alert-display）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、Backend 進入警報 [20261227-weather-alert](../20261227-weather-alert/spec.md)（spec-91）、気象レーダー層 [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)（spec-87）、緊急フラグ UI [20261220-emergency-flag-ui](../20261220-emergency-flag-ui/spec.md)（#192）
- **リポジトリ配置**: `spec/20261227-weather-alert-display/spec.md`
- **前提 main**: `3ff56f5ec491b6101375e0edec4aee9986291436`
- **スロット**: Frontend のみ。Backend / OpenAPI は非変更。

## 概要

位置 API の任意 `weatherAlert` を `Aircraft` へ写像し、レーダーデータブロックへ `WX` / `WX?` 行と強度色の気象リングを描画する。バナー・追加ポーリングなし。「気象セル」トグルは描画レイヤーのみで警報表示に影響しない。

## 背景・課題

### 現状

- Backend（spec-91）が `AircraftLocationDto.weatherAlert` を載せる。Frontend は生成型と `location.ts` の `polledDeferred` のみ。

### 課題（Problem Statement）

- 管制レーダー上でセル侵入・直前進入を読めない。

### なぜ今か（Motivation）

契約が main に入った。#192 / #194 と同じ polledMapped 加算パターンで表示を揃える。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 写像**: `weatherAlert` を `polledMapped` にし、厳格パーサ（無効値→`null`）経由で `Aircraft.weatherAlert` へ。exhaustive partition / `POLLED_AIRCRAFT_DTO_SOURCE` / `applyPolledFields` を更新。
2. **D2 ラベル**: INSIDE=`WX`、PREDICTED=`WX?`。MSAW 行の直後・UNABLE ALT の直前。色は強度（MODERATE `#d29922` / HEAVY `#f85149` / EXTREME `#bc8cff`）。行数ヒットに加算。
3. **D3 リング**: `radius + 5`・`lineWidth 2`・強度色。既存リング（STCA 赤点滅 / 緊急スコーク / MSAW / STCA 黄 / スコーク強調）が無いときだけ、チェーン末尾の分岐で描画。既存リング挙動は不変。
4. **D4 非干渉**: バナーなし・新ポーリングなし。「気象セル」トグルは警報を隠さない。Backend / OpenAPI 非変更。
5. **D5 検証**: パーサ（valid / invalid / missing）、写像と `applyPolledFields`、ラベル順・色・行数、リング優先（既存各リングが気象リングを抑止）の Jest。

### 検討した他案（Alternatives Considered）

- **バナー併設**: PdM D4 で否。データブロック＋リングのみ。
- **MSAW より前のリング優先**: 既存リング不変のため末尾分岐。

### トレードオフ（Trade-offs）

- **メリット**: 位置ポールだけで進入警報をレーダーに出せる。セル描画色と一致。
- **デメリット**: 高優先リング中は気象リングは出ない（ラベルは残る）。

### 非目標（Non-goals）

- Backend 変更、セッション記録、運動への気象影響、バナー、追加ポーリング

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Frontend `npm test` / `npm run build`
- [x] Backend `./gradlew test`（非変更の回帰）
- [x] 本 spec / `spec/spec.md` / README
- [x] Controller レーダー 1440×900 スクリーンショット（WX ラベルとリング）

---

## 影響範囲

- **Frontend**: `weatherAlert.ts`、`aircraftClass`、`location.ts`、`drawAircraft`、Jest、README
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Backend / Frontend README
- **触れない**: `Backend/**`、OpenAPI、気象セルトグルの警報制御、バナー、`radarCanvas` のポーリング経路

---

## 検証

- [x] `cd Frontend && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] Controller レーダーで MODERATE/HEAVY/EXTREME・INSIDE（と可能なら PREDICTED）を視覚確認
