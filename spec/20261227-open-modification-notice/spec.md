# 研究・実験向け改変歓迎の明示（docs + /help）— slice 1（spec-110）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: リポジトリオーナー要望「研究・実験のために自由に書き換えてよい」旨の明示
- **リポジトリ配置**: `spec/20261227-open-modification-notice/spec.md`
- **前提 main**: `c2f1ed08c948d5519297736d44c9c8853e423c44`
- **スロット**: Docs + Frontend `/help` 文言のみ。Backend / OpenAPI / 生成型は非変更。`LICENSE` 本文は不変。

## 概要

MIT のまま、研究・実験向けの改変を歓迎する文言をルート／Frontend／Backend README のライセンス節と `/help` 最終セクション（ja/en）に追加する。AIP Japan 由来データの既存注意も参照する。あわせて `spec/spec.md` に spec-109 / spec-110 の変更履歴行を後付けする。

## 背景・課題

### 現状

- ライセンスは MIT だが、Frontend / Backend README は「研究・教育目的で自由に利用」に留まり、改変の歓迎が弱い。
- `/help` は使い方 8 セクションのみで、オープンソースと改変の案内がない。
- spec-109（i18n + /help）が `spec/spec.md` 変更履歴に未反映。

### 課題（Problem Statement）

- 利用者が「研究・実験のためにコードを書き換えてよい」と安心できない。

### なぜ今か（Motivation）

- オーナーが改変歓迎を明示するよう要求。法律解釈を増やさず、MIT のまま励ます文面にする。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 LICENSE**: `LICENSE` ファイルは一字も変えない。MIT であることの言及と改変歓迎のみ。再配布・商用の制限や法解釈を足さない。AIP 注記は既存の趣旨を新文面で参照。
2. **D2 README**: ルート `## ライセンス` と特徴欄のオープンソース行に改変歓迎（音声認識ハイライト／認知・HF 実験の例）。Frontend / Backend のライセンス節は MIT + 歓迎を短くしルートへ誘導。Frontend README の `/help` 説明は 9 トピック（オープンソースと改変について）に更新。session 節（#238）は維持。
3. **D3 /help**: 最終セクション「オープンソースと改変について / Open source and modification」を ja/en 辞書と `HELP_SECTIONS` に追加（目次 9）。GitHub リンク、MIT、例、AIP 注記。verify-horus / drive の TOC 期待を 8→9。それ以外の Frontend 挙動は変えない。
4. **D4 spec/spec.md**: spec-108（#238 済み）・spec-109（#239 済み）・spec-110 の変更履歴行を追加。
5. **D5 触れない**: Backend コード、`sessionRecordingPanel.tsx`、`sessionWeatherAlertSection.tsx`、`utility/api/session.ts`、`utility/session/**`。新規コメント禁止。`main`（#238）取り込み後は Frontend README の session 節とライセンス節の双方を維持。

### 検討した他案（Alternatives Considered）

- **案 A**: LICENSE に追加条項や NOTICE ファイル。採用しない理由: D1 で MIT 本文不変・法解釈なし。
- **案 B**: `/help` 説明を更新しない。採用しない理由: トピック数と新セクションが README とずれる。

### トレードオフ（Trade-offs）

- **メリット**: 研究利用者が改変してよいと分かる。既存 AIP 注意も再掲。
- **デメリット / 受容する制約**: Frontend README の i18n 未移行範囲（Controller / Operator / Flight Plan Setup 本体）は後続スライス。

### 非目標（Non-goals）

- LICENSE 本文・法的解釈の追加
- Backend / OpenAPI / 生成型の変更
- Controller / Operator / Flight Plan Setup の文言移行

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] `/help` TOC が 9、最終セクションが ja/en で表示
- [x] Jest・FE 全チェック・check-doc-facts・verify-horus `i18n-help`（可能な範囲）
- [x] 1440×900 スクショ（/help ja・新セクション）
- [x] `LICENSE` / Backend コード / 禁止パス非変更

---

## 影響範囲

- **Docs**: ルート / Frontend / Backend README のライセンス節、ルート特徴のオープンソース行、Frontend README の `/help` 説明、本 child spec、`spec/spec.md` 変更履歴
- **Frontend i18n / help**: `messages.ts`、`helpSections.ts`、`helpGuide.tsx`（link ブロック描画）、`helpGuide.test.tsx`（list 項目と GitHub リンクの区別）
- **verify-horus**: `features/i18n-help.md`、`drive/i18n-help.mjs`（TOC 9）
- **触れない**: `LICENSE`、`Backend/**`（README のライセンス節を除く）、session 関連禁止パス

---

## 実装計画

### Phase 1

1. README ライセンス節と `/help` 第 9 セクション
2. `spec/spec.md` 後付け、Jest / FE チェック、スクショ

---

## 検証

- [x] Frontend `npm test` / lint / typecheck / build / format:check / knip / api:check / tailwind:check
- [x] `node scripts/check-doc-facts.mjs`
- [x] `/help` で新セクションと TOC 9 を確認

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）
