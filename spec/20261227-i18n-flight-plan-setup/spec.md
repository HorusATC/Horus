# Flight Plan Setup の i18n（ja/en）— slice 2（spec-111）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-27
- **関連**: i18n 基盤と `/help` [20261227-i18n-usage-guide](../20261227-i18n-usage-guide/spec.md)（spec-109）、Flight Plan Setup UX [20261017-flight-plan-setup-ux](../20261017-flight-plan-setup-ux/spec.md)
- **リポジトリ配置**: `spec/20261227-i18n-flight-plan-setup/spec.md`
- **前提 main**: `c7935b6`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型 / ルート README は非変更。

## 概要

`/flight-plan-setup` の文言を型付き辞書（`fps.*`）へ移し、ページ上部の言語切替で ja / en を切り替えられるようにする。Controller / Operator は実際の管制卓に合わせて英語のまま残し、その方針を `/help` と README に明記する。

## 背景・課題

### 現状

- spec-109 で辞書・`LocaleProvider`・言語切替が入り、トップと `/help` は ja / en に対応した。
- Flight Plan Setup は英語の直書きで、既定ロケール `ja` でも英語表示のままだった。
- ステータス表示の色は、文言が `Error` で始まるか `failed` を含むかで決めていた。

### 課題（Problem Statement）

- シナリオ準備の画面だけ言語が切り替わらない。
- 文言から成否を判定する方式は、翻訳すると壊れる。

### なぜ今か（Motivation）

- 基盤が揃い、残る対象は Flight Plan Setup だけである。Controller / Operator を英語に保つ判断も、あわせて文書化する必要がある。

---

## 方針

### 決定方針（Decision）

1. **D1 範囲**: 翻訳するのは Flight Plan Setup だけ。Controller / Operator は意図的に英語を保つ。両画面でも使う共有の `NumericTextInput` は英語のままとし、変更しない（`ATC_ALTITUDE_STEP_ERROR_MESSAGE` を含む）。
2. **D2 共有コンポーネント**: `flight-plan-setup/` の外にあり Controller / Operator と共有するのは `NumericTextInput` だけ。`LanguageSwitcher` も外部だが、トップ・`/help`・Flight Plan Setup 専用で、変更せずに使う。
3. **D3 英語のまま残す語**: 両ロケールで次を英語に保つ。Horus、Controller / Operator のリンク、ICAO コード、コールサイン、フィックス名、`spawnTime`、`IMMEDIATE`、`T+`、`Now`、`RNAV`、`ATS`、`O/D`、`NAVAID`、`ft`、`kt`、`Lat` / `Lon` / `Alt` / `Hdg` / `GS` / `VS`。
4. **D4 ステータス**: `SetupStatus` はメッセージキーと差し込み値（入れ子のメッセージを含む）を保持し、描画時に現在のロケールで翻訳する。色は `error` だけで決める。Backend / JSON パーサが返す生の英語詳細は、翻訳済みラッパー（`fps.status.errorDetail` など）の中にそのまま入れる。
5. **D5 検証結果**: `validateScenarioForStart` は文言ではなく `ScenarioStartIssue[]`（`code` と差し込み値）を返し、ページが `fps.validate.*` で文にする。
6. **D6 チャート**: canvas に描く文言も `t()` を通し、`locale` の変更で再描画する。
7. **D7 ドキュメント**: 本 child spec、`spec/spec.md` の変更履歴、`Frontend/README.md`、`/help`（言語方針と WEATHER ALERTS の段落を追加）。

### 検討した他案（Alternatives Considered）

- **案 A**: `NumericTextInput` のエラー文も翻訳する。採用しない理由: Operator と共有しており、英語を保つ画面に影響する。
- **案 B**: ステータスを翻訳済み文字列で保持する。採用しない理由: 言語切替の直後に、表示中のステータスが古い言語のまま残る。
- **案 C**: Controller / Operator も翻訳する。採用しない理由: 実際の管制卓に近い英語表示を保つ。

### トレードオフ（Trade-offs）

- **メリット**: キーの欠落は `tsc`、差し込み変数の不一致は Jest で検知できる。ステータスの色が言語に依存しない。
- **デメリット / 受容する制約**: Backend・JSON パーサ・数値欄が返すエラーの詳細は英語のまま表示する。その外側のラッパー文言はロケールに追従する。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更
- Controller / Operator とその画面が使うコンポーネントの変更
- 経路提案・Import / Export・検証条件など、文言以外の振る舞いの変更

---

## 完了条件（Success Criteria）

- [x] D1–D7
- [x] Jest: 辞書の差し込み変数、構造化した検証結果、ページのステータスと色、ヘッダーの ja→en、canvas の再描画、表示中ステータスのロケール切替再描画
- [x] 数値欄は従来どおり `NumericTextInput`（`type="number"` は使わない）
- [x] `verify-horus` の `flight-plan-setup` が ja / en の両方で動く

---

## 影響範囲

- **Frontend utility/i18n**: `fps.*` キー、`help.what.p3`・`help.session.p3` の追加、`help.operator.p1`・`help.fps.p1` の更新
- **Frontend utility/flightPlanSetup**: `setupStatus.ts`、`scenarioPageUtils.ts`
- **Frontend app / components**: `app/flight-plan-setup/page.tsx`、`components/flight-plan-setup/*`
- **verify-horus**: `flight-plan-setup` の drive と feature、`i18n-help` の feature
- **触れない**: `Backend/**`、ルート `README.md`、`/controller`、`/operator`、`NumericTextInput`

---

## 実装計画

### Phase 1

1. `fps.*` 辞書と help 文言
2. `SetupStatus` と `ScenarioStartIssue`
3. 各コンポーネントとページを `useLocale().t()` に接続し、ヘッダーへ言語切替を追加
4. Jest・drive・ドキュメント

---

## 検証

- 対象の Jest、lint、typecheck
- `node .cursor/skills/verify-horus/verify.mjs drive flight-plan-setup`。スクリーンショットは経路付きサンプルを読み、機体を選択して経路編集欄が見える 1440×900 の `spec111-fps-ja.png`（既定の日本語）と `spec111-fps-en.png`（EN 切替後。ステータス行も英語）

---

## 未解決事項（Unresolved Questions）

なし
