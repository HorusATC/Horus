# Frontend wind profile readout — ロードマップ 6-3（spec-100）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3、高度別風 Backend [20261227-wind-profile](../20261227-wind-profile/spec.md)（spec-89）、気象セル層 [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)（spec-87）、気象リフレッシュ [20261227-weather-refresh](../20261227-weather-refresh/spec.md)（spec-90）
- **リポジトリ配置**: `spec/20261227-wind-profile-readout/spec.md`
- **前提 main**: `a9f7e8299e5151c8b5ed9f354ce4212c9ec13217`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型は非変更。`spec/spec.md`・ルート README・`Backend/**` は並行 Backend レーンが更新する。

## 概要

`GET /api/scenario/weather` が既に返す任意 `windProfile` を既存の気象ポーリング経由で読み取り、Controller / Operator の「レーダー表示」内・気象セル設定の近くに、高度昇順の読取専用リードアウトを出す。プロファイル無しシナリオの UI は現状とバイト同一。

## 背景・課題

### 現状

- Backend（spec-89）は読込時のみ `windProfile: { altitudeFt, directionDeg, speedKt }[]` を weather GET に載せる。
- Frontend `utility/api/weather.ts` は `cellCount` / `cells` だけを厳格パースし、`windProfile` を無視する。
- 気象セルの取得・描画・トグル（spec-87 / spec-90）は稼働中。

### 課題（Problem Statement）

- 高度別風がシナリオに載っていても、管制画面からレベル一覧を確認できない。

### なぜ今か（Motivation）

- 契約とポーリング経路が揃っており、表示専用の加算スライスで閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 表示**: 非空の `windProfile` があるときだけ、高度昇順のコンパクトな読取専用リードアウト（例: `3000ft 240° 15kt`）を既存の気象セル表示設定の近くに出す（Controller / Operator のレーダー表示）。欠如・`null`・空配列は何も描画せず、現状 UI と同一。不正な `windProfile` はそれ自体を無視し、セルのパース失敗やセル表示の変化を起こさない。
2. **D2 契約**: Backend / OpenAPI / 生成型は変更しない。生成型に `windProfile` があればそれを使い、無ければ最小のローカル型。
3. **D3 テスト**: パーサ（present / absent / null / empty / malformed＋有効セル）と render/hide の Jest。既存テストは変更しない。変更行の Frontend mutation は緑。表示のみで `<input type="number">` は使わない。
4. **D4 ドキュメント**: 本 child spec と `Frontend/README.md` の気象節のみ。`spec/spec.md`・ルート `README.md`・`Backend/**` は編集しない（並行 Backend レーン）。
5. **D5 品質**: 新規コメントなし。lint / Stryker 例外なし。新規ポーリング・新規エンドポイントなし（既存 weather fetch/poll を再利用）。

### 検討した他案（Alternatives Considered）

- **案 A**: 風プロファイル専用の新規ポーリング。採用しない理由: 既存 weather GET に載っているため重複。
- **案 B**: OpenAPI / 生成型を手編集。採用しない理由: D2 で非変更。契約は既に生成型にある。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ風を管制画面で即確認できる。プロファイル無しは見た目不変。
- **デメリット / 受容する制約**: 補間値や機体高度での現在風は出さない（レベル一覧のみ）。

### 非目標（Non-goals）

- Backend / ATIS / 運動モデルの変更
- 風プロファイルの編集 UI
- セル高度帯フィルタやリアルタイムフィード

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] パーサと render/hide の Jest。既存テスト非変更
- [x] utility/** 変異: Survived / NoCoverage = 0（変更行）
- [x] Frontend `npm test` / `npm run build`、Backend `./gradlew test`
- [x] 1440×900 でリードアウトが見えるスクショ（`/opt/cursor/artifacts` と bot store）
- [x] `api.generated.ts` / `openapi.json` / `Backend/**` / `spec/spec.md` / ルート README 非変更

---

## 影響範囲

- **Frontend utility/api**: `weather.ts`（`windProfile` 任意パース・整形）
- **Frontend utility/radar**: `weatherPollLoop`（成功時にプロファイルも通知。失敗時は前回保持）
- **Frontend context / components**: 気象表示 Context にレベル配列、`WeatherDisplaySetting` 近傍のリードアウト
- **Docs**: 本 spec、`Frontend/README.md` 気象節
- **触れない**: `Backend/**`、`openapi.json`、`api.generated.ts`、`spec/spec.md`、ルート `README.md`

---

## 実装計画

### Phase 1

1. `parseWeatherResponse` が有効な `windProfile` だけを付与（不正は無視）
2. 既存 poll 成功経路でレベルを Context へ
3. 気象セル設定の下に読取専用リードアウト
4. Jest・mutation・スクショ・README

---

## 検証

- [x] `cd Frontend && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] `npm run test:mutation:changed -- --base a9f7e8299e5151c8b5ed9f354ce4212c9ec13217`
- [x] 手動: windProfile 付きシナリオで 1440×900 スクショ

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）

---

## 関連ドキュメント

- [spec/20261227-wind-profile/spec.md](../20261227-wind-profile/spec.md)
- [spec/20261227-weather-radar-layer/spec.md](../20261227-weather-radar-layer/spec.md)
- [spec/20261227-weather-refresh/spec.md](../20261227-weather-refresh/spec.md)
- [Frontend/README.md](../../Frontend/README.md)
