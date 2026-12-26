# Radar Canvas レイヤー分割（T-9）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親 spec**: [spec/spec.md T-9](../spec.md)
- **Roadmap**: T-9 RadarCanvas 最適化

## 概要

`Frontend/components/radarCanvas.tsx` を、見た目・挙動を変えずに「データ取得・状態」と「rAF 描画ループ」へ分離し、描画は順序付きレイヤー関数の列として実行する。気象セルなど次のオーバーレイ追加の土台にする。

## 背景・課題

### 現状

- 描画・ポーリング・ポインタ処理が 1 コンポーネントに集約されている（約 870 行）。
- 地図・レンジリング・ローズ・機体・RBL の z 順は関数呼び出し順に依存し、新レイヤー追加時に順序を壊しやすい。
- ダブルバッファ切替が毎フレーム `setState` しており、描画以外の再レンダーを誘発する。

### 課題（Problem Statement）

- 気象セルなどのオーバーレイを安全に差し込む受け口がない。
- rAF 依存と状態更新が絡み、最適化の起点が不明瞭。

### なぜ今か（Motivation）

- ロードマップ T-9。天気セル等の次スライスの前提。挙動変更なしの純粋リファクタなので先行できる。

---

## 方針

### 決定方針（Decision）

**D1 Split**

- 状態・ポーリング（位置／速度・poll gate・選択・refs）をモジュール／薄いコンポーネント側に残し、描画は `utility/radar` の純関数レイヤー列へ移す。
- 各レイヤーは `RadarDrawContext`（`ctx`・キャンバス・`RadarDrawSnapshot`）を受け取る。
- レジストリ `RADAR_DRAW_LAYERS` の順序が現行 z 順と一致する。

現行 z 順（レジストリ ID）:

1. `background` — 黒クリア＋ 2D 状態リセット
2. `map` — ATS／RNAV／Fix（`renderMap`）
3. `rangeRings`
4. `runways`
5. `compassRose`
6. `aircraft` — `DrawAircraft.drawAircraft`（待機軌跡・FP 経路・履歴・マーカー／STCA・速度ベクトル・データブロックを機体単位の既存順で描画）
7. `rbl`

待機オーバーレイは機体レイヤー内に残す。全機の hold を先にまとめて描くと、複数機時の相対 z が変わるため。

**D2 Behaviour identical**

- ポーリング間隔・stale ガード・イベント・Controller／Operator 差・設定 Context は不変。
- 新機能・新設定なし。

**D3 Performance hygiene**

- rAF の `useEffect` 依存は `atsRouteData` のみ（従来どおり `latestRef`）。
- ダブルバッファ index は ref のみ（毎フレーム `setState` しない）。
- フレーム内の自明なオブジェクト再生成を避ける。

### 新レイヤーの追加方法（次: 気象セル）

1. `utility/radar/layers/<name>Layer.ts` に `draw(drawContext)` を置く。
2. `layerRegistry.ts` の `RADAR_DRAW_LAYER_ORDER` / `RADAR_DRAW_LAYERS` に、望む z 位置へ挿入する（例: 気象セルは `map` の後・`aircraft` の前）。
3. 必要なデータは `RadarDrawSnapshot` にフィールドを足し、コンポーネント側で ref からスナップショットへ写す。
4. `layerRegistry.test.ts` の期待順序を更新する。

### 検討した他案（Alternatives Considered）

- **案 A**: 待機・STCA を独立レイヤーに完全分離。採用しない理由: 機体内描画順の互換が崩れる。
- **案 B**: コンポーネント内の関数分割のみ。採用しない理由: レジストリがなく次オーバーレイの差し込み口が弱い。

### トレードオフ（Trade-offs）

- **メリット**: レイヤー追加がレジストリ 1 行＋純関数。utility は変異テスト対象。
- **デメリット / 受容する制約**: hold／STCA の見た目分離は次段。本 PR は見た目ゼロ変更。

---

## 完了条件（Success Criteria）

- [x] レイヤーレジストリが現行 z 順を固定するテストを持つ
- [x] 切り出した `utility/radar/**` に Jest があり、変更行の変異で Survived / NoCoverage が 0
- [x] 既存 radar／描画テストがパス（import 移動以外の assertion 変更なし）
- [x] knip が ignore なしでパス
- [x] Controller 1440×900 の before／after スクショが視覚的に同一（機体運動のみ差）

---

## 影響範囲

- **Frontend/components/radarCanvas.tsx**: オーケストレーションのみに縮小
- **Frontend/utility/radar/***: 描画レイヤー・ポーリング・ヒットテスト等
- **spec / Frontend README**: T-9・構造説明
- **Backend / openapi / scenario / autoSpawnPanel**: 触れない

---

## 検証

- [x] Frontend: typecheck / lint / format / knip / jest / build / mutation:changed
- [x] before／after スクショ比較
