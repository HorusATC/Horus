# 真方位コンパスローズ（方位目盛）（spec-77）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親インデックス**: [spec/spec.md Phase 2](../spec.md)、ギャップ台帳 [20261017-terminal-radar-gaps](../20261017-terminal-radar-gaps/spec.md)
- **先行言及**: [20261122-atis-qnh](../20261122-atis-qnh/spec.md)（方位目盛を次候補とした）

## 概要

レーダー（north-up）にキャンバス中心まわりの**真方位目盛（コンパスローズ）**を描く。10° 刻みのティック、30° ごとの長ティックと三桁ラベル（000‥330）、000 付近に小さな `T`（true）。`レーダー表示` パネルに「方位目盛」ON/OFF（既定 ON）。レンジリング・表示範囲とは独立。Frontend のみ。

## 背景・課題

### 現状

- 針路・RBL・滑走路は真方位フレーム。レンジリングはあるが、画面縁の方位目盛はない。
- ギャップ台帳と ATIS QNH spec が方位目盛を残課題／次候補としている。

### 課題（Problem Statement）

- ベクタ指示や RBL の真方位を、レーダー上で目視照合する基準線がない。

### なぜ今か（Motivation）

ターミナル到着のコア（速度・制限・間隔・ファイナル）と ATIS／RBL が揃った。画面装飾のうち訓練価値が高く、Frontend のみで閉じられるスライス。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: キャンバス中心に描画（`/controller`・`/operator`）。10° ティック、30° 長ティック＋`000`‥`330`、000 付近に `T`。半径 = `min(W,H)/2 − margin`。ラベルはティックの内側。地図・レンジリングの後、機体の前（`renderMapOnCanvas`）。「レーダー表示」に「方位目盛」チェック（既定 ON）。色はレンジリングと同系の控えめ色。
2. **D2**: 最小半径未満では何も描かず throw しない。`GLOBAL_SETTINGS.canvasWidth/Height` から再計算。スクリーン空間オーバーレイ（パン／セクターでも中心固定）。トグルは非永続。磁差なし。既存の描画・ポール・選択・API は不変。
3. **D3**: 新規 `utility/compassRose/compassRose.ts`（+ test）、`context/compassRoseSettingContext.tsx`、`components/compassRoseSetting.tsx`。編集は `radarCanvas.tsx`（ref で設定読取）、`radarViewSetting.tsx`、`app/controller/page.tsx` / `app/operator/page.tsx`（provider）。Backend／API／OpenAPI・セクター境界・レンジリング本体・`<input type="number">` は触らない。
4. **D4**: Jest（`npm test`）でティック／ラベル／角度／半径／無効・過小／save-restore、トグル／コンテキスト。lint 0 warnings、typecheck、build。`test:mutation:changed` で変更 `Frontend/utility/**` の Survived / NoCoverage 0（テストで達成。抑制禁止）。
5. **D5**: 本 spec。ギャップ台帳の方位目盛を Done。`spec/spec.md` 変更履歴（任意で Phase 2 行）。`Frontend/README.md` レーダー表示。ルート README にレーダー機能列挙があれば追記。wiki は bot store のみ。Controller 1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **案 A: 磁方位目盛。** 却下: シミュレータは真方位フレームで、磁差を入れない（D2）。
- **案 B: 表示範囲に連動する地理円上の目盛。** 却下: パンで中心がずれると使いづらく、レンジリングと役割が重なる。スクリーン固定が訓練 UI として単純。

### トレードオフ（Trade-offs）

- **メリット**: 真方位の視覚基準が常時あり、RBL／針路指示と揃う。Frontend のみ。
- **デメリット / 受容**: 地理方位ではなく画面中心基準。磁方位は出さない。トグルはリロードで戻る。

---

## 完了条件（Success Criteria）

- [x] 方位目盛がキャンバス中心に描かれ、000 が上・090 が右（north-up）
- [x] 36 ティック／12 長ティック、ラベル 000‥330 と `T`
- [x] 無効時・最小半径未満で描画なし（throw なし）
- [x] 「方位目盛」トグル（既定 ON）がレンジリングと独立
- [x] Frontend lint / test / typecheck / build
- [x] `npm run test:mutation:changed` で Survived / NoCoverage 0

---

## 影響範囲

- **Frontend/utility/compassRose/**: 描画
- **Frontend/context/compassRoseSettingContext.tsx** / **components/compassRoseSetting.tsx**: 設定
- **radarCanvas.tsx** / **radarViewSetting.tsx** / **controller・operator page**: 配線
- **spec / README**: 本仕様・台帳・索引

---

## 実装計画

### Phase 1（本スライス）

1. `drawCompassRose` と Jest。
2. Context・設定 UI・パネル要約。
3. `radarCanvas` でレンジリング／滑走路の後に描画。両ページに provider。
4. ドキュメント・スクショ・mutation。

---

## 検証

- [x] `npm test` / `lint` / `tsc --noEmit` / `build`
- [x] `npm run test:mutation:changed -- --base origin/main`
- [x] Controller 1440×900 で目盛ラベルが読める

---

## 未解決事項（Unresolved Questions）

- なし（磁方位・地理連動は後続の別スライス）。

## フォローアップ

- **レンジリング距離ラベルと 090 の重なり**: 東ラジアル上の `"N NM"` とローズの `090` が重なる。回避は [20261227-radar-ring-label-and-track-history-setting](../20261227-radar-ring-label-and-track-history-setting/spec.md)（spec-78）で、ローズ enabled 時にラベルを 45° へ移す。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md)
- [20261017-terminal-radar-gaps](../20261017-terminal-radar-gaps/spec.md)
- [20261122-atis-qnh](../20261122-atis-qnh/spec.md)
- [20260318-range-rings-display](../20260318-range-rings-display/spec.md)
- [20261227-radar-ring-label-and-track-history-setting](../20261227-radar-ring-label-and-track-history-setting/spec.md)
