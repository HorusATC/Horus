# Frontend weather-cell altitude-band display filter — ロードマップ 6-3 follow-up（spec-105）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3、Issue [#70](https://github.com/HorusATC/Horus/issues/70)、気象セル層 [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)、気象リフレッシュ [20261227-weather-refresh](../20261227-weather-refresh/spec.md)、風読出し [20261227-wind-profile-readout](../20261227-wind-profile-readout/spec.md)
- **リポジトリ配置**: `spec/20261227-weather-altitude-band-filter/spec.md`
- **前提 main**: `d9ffdc5b993b953280b01445070a696f88498e2e`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型は非変更。`spec/spec.md`・ルート README・`Backend/**` は並行 Backend レーンが更新する。

## 概要

レーダー表示の「気象セル」トグル直下に高度帯セレクトを追加し、セル塗り／輪郭の描画対象だけを帯で絞る。`weatherAlert` / WX タグ・風プロファイル読出し・Backend・ポーリングは変えない。帯 ALL では現行と同一描画。

## 背景・課題

### 現状

- 気象セルは `baseAltitudeFt` / `topAltitudeFt` を持てるが、レーダーは全セルを無条件に描画する。
- 表示トグルは描画 ON/OFF のみ。高度による表示フィルタはない。

### 課題（Problem Statement）

- 訓練中に関心高度帯以外のセルが常時重なり、視認性が落ちる。

### なぜ今か（Motivation）

- セル高度フィールドと表示トグル経路が揃っており、描画フィルタのみの加算で閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 範囲**: Controller / Operator のレーダー表示にある気象セルトグル直下に高度帯セレクトを置く。フィルタ対象はレーダー上のセル塗り／輪郭のみ。`weatherAlert` / WX・風読出し・Backend・ポーリングは非変更。
2. **D2 設計**: `weatherDisplaySettingContext` に `altitudeBand` / `setAltitudeBand`（既定 `ALL`、非永続）。`<select>` のみ（`<input type="number">` 禁止）。選択肢: ALL / SFC–10000 / 10000–FL200 / FL200–FL300 / FL300–FL400 / FL400+。純ヘルパー `weatherCellOverlapsBand`（`Frontend/utility/radar/weatherAltitudeBand.ts`）で `[base ?? 0, top ?? 60000]` と帯の inclusive overlap（ALL は常に true、FL400+ は上限開）。帯を `weatherLayer` まで通し、そこでフィルタする。
3. **D3 振る舞い**: ALL は現行と同一。トグル OFF は全非表示。高度フィールド無しセルは全帯で表示（欠如 base=0 / top=60000）。
4. **D4 テスト**: Jest。ヘルパー境界・`weatherLayer` 帯フィルタ・設定セレクト。既存気象テストは維持。`npm test` / lint / typecheck / build / format:check / knip / api:check。
5. **D5 ドキュメント**: 本 child spec と `Frontend/README.md` 気象節のみ。`spec/spec.md`・ルート `README.md`・`Backend/**` は編集しない（並行 Backend レーン）。

### 検討した他案（Alternatives Considered）

- **案 A**: 数値入力で任意帯を指定。採用しない理由: D2 で `<select>` 固定。帯は訓練用の固定セットで足りる。
- **案 B**: Backend で帯フィルタ API。採用しない理由: 表示専用。全セルは既に GET で届く。

### トレードオフ（Trade-offs）

- **メリット**: 関心帯だけを即座に絞れる。ALL／トグル OFF／無高度セルの互換を保てる。
- **デメリット / 受容する制約**: 帯は固定プリセットのみ。警報タグは帯と連動しない。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更
- `weatherAlert` / WX タグや風プロファイル読出しの連動
- 帯の永続化（localStorage）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] ヘルパー・レイヤー・設定セレクトの Jest
- [x] Frontend `npm test` / lint / typecheck / build / format:check / knip / api:check
- [x] 1440×900 で帯フィルタが見えるスクショ（`/opt/cursor/artifacts` と bot store）
- [x] `api.generated.ts` / `openapi.json` / `Backend/**` / `spec/spec.md` / ルート README 非変更

---

## 影響範囲

- **Frontend utility/radar**: `weatherAltitudeBand.ts`、`layers/weatherLayer.ts`、`drawContext.ts`
- **Frontend context / components**: 気象表示 Context・`WeatherDisplaySetting`・`RadarCanvas` スナップショット
- **Docs**: 本 spec、`Frontend/README.md` 気象節
- **触れない**: `Backend/**`、`openapi.json`、`api.generated.ts`、`spec/spec.md`、ルート `README.md`

---

## 実装計画

### Phase 1

1. `weatherAltitudeBand` ヘルパーと既定／ラベル定数
2. Context・UI セレクト・RadarCanvas → snapshot → weatherLayer
3. Jest・手動スクショ・ドキュメント

---

## 検証

- [x] `npm test` / lint / typecheck / build / format:check / knip / api:check
- [x] SFC–10000 で HEAVY/MODERATE 帯付きセルが消え、LIGHT 無高度セルが残る（tokyo-weather-scenario）

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）
