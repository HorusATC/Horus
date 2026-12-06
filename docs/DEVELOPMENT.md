# Horus 開発方針

## 実装計画（spec）の作成

新機能・リファクタリング・設計変更を実施する際は、**必ず spec を作成**してください。

### spec の形式

- **パス**: `spec/YYYYMMDD-xxxxxx/spec.md`（YYYYMMDD は作成日または着手予定日、xxxxxx は内容を表すスラッグ）
- **メタデータ**: Status, Author, Date（RFC/ADR 形式）
- **概要・背景・課題**: 問題の定義、なぜ今か
- **方針**: 決定方針、検討した他案、トレードオフ（MADR 風）
- **完了条件**: 測定可能な Success Criteria（Google Design Doc 風）
- **影響範囲・実装計画**: Phase ごとのステップ
- **検証・未解決事項**: テスト方針、残課題

| 原則 | 内容 |
|------|------|
| **問題ファースト** | 「なぜ」を先に、解決策は後で |
| **他案の検討** | 採用しなかった案と理由を書く |
| **トレードオフの明示** | メリット・デメリットと、受容する制約を書く |
| **測定可能な条件** | 「速い」「使いやすい」ではなく具体的な完了条件 |
| **実装中立** | 可能な範囲で What/Why を中心に、How は設計に委ねる |

### 新規作成

```bash
npm run spec:new <スラッグ>   # spec/YYYYMMDD-<スラッグ>/spec.md を作成（日付は実行日）
```

## レビュー品質ゲート

判断ゲートは [pr-quality-gates.mdc](../.cursor/rules/pr-quality-gates.mdc)（R1–R10）。PR 本文の必須節は [PR テンプレート](../.github/PULL_REQUEST_TEMPLATE.md)、検査は `.github/scripts/check_pr_body.py`（ローカル: `PR_BODY='...' python3 .github/scripts/check_pr_body.py`、`--self-test`）。変更行の変異テスト: `cd Frontend && npm run test:mutation:changed -- --base origin/main`（`utility/**` は Survived / NoCoverage で CI 失敗、他は報告のみ）。

整数表示は `formatDisplayWholeNumber`、TCPA 秒は `formatTcpaSecondsLabel`（ESLint が非テストの `toFixed(0)` を禁止）。構造・`@Valid`・`jakarta.*` は `ArchitectureRulesTest`、README API 表は `ReadmeApiTableTest`、`<input type="number">` 禁止と理由なし disable は ESLint number-input と `eslintNoNumberInput.test.ts`、Tailwind ATC テーマは `tailwind:check`（再掲しない）。

## 関連ドキュメント

- [Backend README](../Backend/README.md)
- [Frontend README](../Frontend/README.md)
- [20261129-review-quality-gates](../spec/20261129-review-quality-gates/spec.md) — 本ゲートの spec
