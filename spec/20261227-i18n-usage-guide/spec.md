# Frontend i18n foundation (ja/en) + in-app usage guide — slice 1（spec-109）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ユーザー要望「アプリ内の使い方ページ」「i18n 対応」
- **リポジトリ配置**: `spec/20261227-i18n-usage-guide/spec.md`
- **前提 main**: `420696f674aa9aa77296c43b6a9a482dfcb87630`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型は非変更。`spec/spec.md`・ルート README・`Backend/**` は本 PR では編集しない（D5）。

## 概要

ロケール `ja` / `en`（既定 `ja`）の型付き辞書と React Context、言語切替 UI を導入し、トップページ文言を辞書化する。あわせてアプリ内使い方ガイド `/help` を追加する。Controller / Operator / Flight Plan Setup の画面本文移行は後続スライス。

## 背景・課題

### 現状

- UI 文言がコンポーネントに直書きで、言語切替がない。
- 使い方はリポジトリ README に依存し、アプリ内にガイドがない。

### 課題（Problem Statement）

- 訓練利用者がアプリ内で言語と手順を切り替えられない。

### なぜ今か（Motivation）

- プロダクトオーナーがアプリ内ガイドと i18n を明示要求。基盤スライスを先に固定する。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 範囲**: (a) i18n 基盤（`ja`/`en`、既定 `ja`、型付き辞書、Context/hook、localStorage、`<html lang>` 同期。SSR/初回は `ja`）。(b) 日本語/EN ボタン切替（トップと `/help`）。(c) トップページ文言の辞書化と `/help` リンク。(d) `/help` 静的ガイド（8 セクション、ja/en）。Controller/Operator/Flight Plan Setup は非移行。
2. **D2 設計**: `Frontend/utility/i18n/`、`context/localeContext.tsx`、`components/languageSwitcher.tsx`、`components/helpGuide.tsx`。ATC テーマ。`<input type="number">` 禁止。新規コメント禁止。
3. **D3 振る舞い**: Backend/API 非変更。layout で Provider を巻くが他画面の見た目は変えない。
4. **D4 テスト**: Jest（Provider/hook、switcher、トップ両ロケール、help 全セクション）。FE 全チェック＋変更行 mutation。
5. **D5 ドキュメント**: 本 child spec と `Frontend/README.md` のみ。`spec/spec.md`・ルート README・`Backend/**` は編集しない。

### 検討した他案（Alternatives Considered）

- **案 A**: next-intl 等の npm 依存。採用しない理由: D1 で依存なしの型付き辞書と明示。
- **案 B**: 全画面を一括移行。採用しない理由: スライス 1 は基盤＋トップ＋help に限定。

### トレードオフ（Trade-offs）

- **メリット**: キー欠落を `tsc` で検知。ハイドレーション安全。アプリ内ガイドで README 依存を減らす。
- **デメリット / 受容する制約**: 他画面は未翻訳のまま。辞書は手メンテ。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更
- Controller / Operator / Flight Plan Setup の文言移行
- `spec/spec.md`・ルート README の更新（後続 docs PR）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Jest: 辞書キー、Provider、switcher、ホーム、help
- [x] Frontend `npm test` / lint / typecheck / build / format:check / knip / api:check / mutation:changed
- [x] 1440×900 スクショ（help ja/en、home ja）
- [x] `Backend/**` / `openapi.json` / `api.generated.ts` / `spec/spec.md` / ルート README 非変更

---

## 影響範囲

- **Frontend utility/i18n**: 辞書・翻訳・help セクションデータ・storage
- **Frontend context / components / app**: LocaleProvider、LanguageSwitcher、HelpGuide、トップ、layout、`/help`
- **Frontend scenario catalog**: ラベル／要約を MessageKey 化
- **Docs**: 本 spec、`Frontend/README.md`
- **Docs / verify**: `.cursor/skills/verify-horus/features/i18n-help.md`（`Frontend/app/help/page.tsx` の FEATURE 請求項）、drive `i18n-help.mjs`；sample-scenarios drive は要約の `機`/`aircraft` 両対応
- **触れない**: `Backend/**`、`openapi.json`、`api.generated.ts`、`spec/spec.md`、ルート `README.md`、Controller/Operator/Flight Plan Setup 画面本体、並行レーンの session weather alert 関連ファイル

---

## 実装計画

### Phase 1

1. i18n 基盤と Provider
2. LanguageSwitcher・トップ辞書化・`/help`
3. Jest・手動スクショ・ドキュメント

---

## 検証

- [x] `npm test` / lint / typecheck / build / format:check / knip / api:check / test:mutation:changed
- [x] `/` と `/help` で ja↔en 切替と永続化を確認

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）
