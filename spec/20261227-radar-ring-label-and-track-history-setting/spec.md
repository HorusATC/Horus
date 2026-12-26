# レンジリングラベル回避と履歴ドット設定 UI（spec-78）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親インデックス**: [spec/spec.md Phase 2](../spec.md)（2-1 拡張、2-2 ラベル配置）
- **回帰元**: [20261227-compass-rose-true-bearing](../20261227-compass-rose-true-bearing/spec.md)（spec-77）
- **関連**: [20260318-range-rings-display](../20260318-range-rings-display/spec.md)

## 概要

Frontend のみの加算スライス。（1）方位目盛 ON 時にレンジリング距離ラベルを東側ラジアルから 45°（北東）へ移し、「090」との重なりを解消する。（2）履歴ドットの点数・間隔を「レーダー表示」パネルから変更できるようにする（既定は従来どおり 3 点・10 秒間隔）。Backend / API / OpenAPI は触らない。

## 背景・課題

### 現状

- `drawRangeRings` は各リングラベルを東側（`centerX + radiusPx + 4, centerY + 4`）に描く。コンパスローズの `090` も同じ東ラジアル上にあり、例として「60 NM」と「090」が重なる。
- 履歴ドットは `TRACK_DISPLAY_DOT_COUNT=3` / `TRACK_DISPLAY_INTERVAL_SEC=10` 固定で、UI から変えられない。

### 課題（Problem Statement）

- 方位目盛を有効にすると距離ラベルが読めない。
- ロードマップ 2-1 の拡張「点数/間隔の設定 UI」が未着手。

### なぜ今か（Motivation）

spec-77 直後の回帰を閉じつつ、2-1 の残拡張を同スライスで片付ける。どちらも Frontend 描画・設定のみで閉じる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: （1）方位目盛が有効なとき、各リングラベルを 45°（北東）ラジアル上・リング半径 + 4px の点に**中心揃え**で描く。無効時は現行の東側配置をそのまま。円・色・フォント・トグル・間隔は不変。（2）「レーダー表示」に「履歴ドット」を追加し、点数 `0,1,2,3,4,5,6,8`（既定 3、0 は非表示）と間隔 `5,10,15,20,30` 秒（シミュレーション秒、既定 10）の 2 つの `<select>`。オフセットは `(i+1)×interval`（`i < count`）。既定で `[10,20,30]`。パネル要約に現在値を出す。
2. **D2**: 画面外ラベルのクリップは現行どおり。リング無効時は何も変えない。方位目盛が有効でもキャンバス過小でローズ自体が描かれない場合でも、**ラベル配置はローズの enabled フラグに従う**（幾何ではなく設定）。履歴: 保存履歴を超えるサンプルは黙ってスキップ。シミュレーション速度スケールと `isTrackHistoryFreshForDraw` は不変。設定は非永続。既定描画は現行と同一。API / ポーリング / Backend 変更なし。
3. **D3**: `routeRenderer.ts` の `drawRangeRings` に末尾オプション `labelPlacement: "east" | "northEast" = "east"`。`radarCanvas.tsx` はローズ enabled 時に `"northEast"` を渡す（既存 `compassRoseEnabledRef`）。`trackHistoryDisplaySamples.ts` に純粋ヘルパ `trackDisplayOffsetsSec(count, intervalSec)` と、`selectTrackDisplaySamples` のオプション引数（既定は現行定数）。`drawAircraft.ts` に末尾オプション `trackHistoryDisplay`。新規 `context/trackHistoryDisplaySettingContext.tsx` と `components/trackHistoryDisplaySetting.tsx`。`radarViewSetting.tsx` と controller / operator page を配線。Backend / API / OpenAPI、コンパスローズ幾何、`<input type="number">` は触らない。
4. **D4**: Jest: east 既定座標不変、northEast は各軸 `r/√2`、disabled は無描画。オフセット既定 `[10,20,30]`、カスタム組合せ、count 0 → サンプルなし、速度スケール継続。context / component の既定と select 変更。既存 `drawAircraft` テストは無変更でパス。lint 0 warnings、typecheck、build。変更 `Frontend/utility/**`（`routeRenderer.ts` / `trackHistoryDisplaySamples.ts` / `drawAircraft.ts`）の mutation は Survived / NoCoverage 0（抑制禁止）。
5. **D5**: 本 spec。コンパスローズ spec にフォローアップ注記。レンジリング spec のラベル配置記述を更新。`spec/spec.md` の 2-1 拡張 Done + 変更履歴。`Frontend/README.md` のレンジリング／履歴ドット。wiki は bot store のみ。Controller 1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **案 A: ラベルを常に北東へ。** 却下: ローズ OFF 時は東側が既知の見え方であり、回帰を避ける。
- **案 B: 履歴を localStorage 永続。** 却下: D2 で非永続。速度ベクトル等と揃えず、本スライスは表示のみ。

### トレードオフ（Trade-offs）

- **メリット**: 090 と距離ラベルが重ならない。訓練で軌跡の点数・間隔をその場で調整できる。
- **デメリット / 受容**: ローズ ON かつ過小キャンバスでも北東配置になる（ラベルと 090 の衝突回避を優先）。設定はリロードで戻る。

---

## 完了条件（Success Criteria）

- [x] ローズ ON で距離ラベルが 45° ラジアル（中心揃え）、OFF で東側座標が現行どおり
- [x] 過小キャンバスでローズ無描画でも enabled なら北東配置
- [x] 履歴ドットの点数・間隔 select、既定 `[10,20,30]`、0 で非表示、要約表示
- [x] Frontend lint / test / typecheck / build
- [x] `npm run test:mutation:changed` で utility 変更行 Survived / NoCoverage 0

---

## 影響範囲

- **Frontend/utility/AtsRouteManager/routeRenderer.ts**: `labelPlacement`
- **Frontend/utility/aircraft/trackHistoryDisplaySamples.ts** / **drawAircraft.ts**: 可変オフセット
- **Frontend/context/trackHistoryDisplaySettingContext.tsx** / **components/trackHistoryDisplaySetting.tsx**: 設定 UI
- **radarCanvas.tsx** / **radarViewSetting.tsx** / **controller・operator page**: 配線
- **spec / README**: 本仕様・索引・フォローアップ

---

## 実装計画

### Phase 1（本スライス）

1. `drawRangeRings` の `labelPlacement` と Jest。
2. `trackDisplayOffsetsSec` / `selectTrackDisplaySamples` オプションと Jest。
3. Context・設定 UI・パネル要約・両ページ provider。
4. `radarCanvas` 配線、`drawAircraft` 末尾オプション。
5. ドキュメント・スクショ・mutation。

---

## 検証

- [x] `npm test` / `lint` / `tsc --noEmit` / `build`
- [x] `npm run test:mutation:changed -- --base origin/main`
- [x] Controller 1440×900 で 090 とリングラベルが重ならず、「履歴ドット」UI が見える

---

## 未解決事項（Unresolved Questions）

- なし。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md)
- [20261227-compass-rose-true-bearing](../20261227-compass-rose-true-bearing/spec.md)
- [20260318-range-rings-display](../20260318-range-rings-display/spec.md)
