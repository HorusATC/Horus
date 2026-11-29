# Horus 開発方針

## 実装計画（spec）の作成

新機能・リファクタリング・設計変更を実施する際は、**必ず spec を作成**してください。

### spec の形式

- **パス**: `spec/YYYYMMDD-xxxxxx/spec.md`
- **YYYYMMDD**: spec 作成日または着手予定日（例: 20260308）
- **xxxxxx**: 機能名・変更内容を表すスラッグ（例: frontend-bff, flight-plan）

### spec に含める内容

- **メタデータ**: Status, Author, Date（RFC/ADR 形式）
- **概要・背景・課題**: 問題の定義、なぜ今か
- **方針**: 決定方針、検討した他案、トレードオフ（MADR 風）
- **完了条件**: 測定可能な Success Criteria（Google Design Doc 風）
- **影響範囲・実装計画**: Phase ごとのステップ
- **検証・未解決事項**: テスト方針、残課題

### spec 記述のベストプラクティス

| 原則 | 内容 |
|------|------|
| **問題ファースト** | 「なぜ」を先に、解決策は後で。Motivation を明確に |
| **他案の検討** | 採用した案以外に何を検討したか、なぜ却下したかを記載 |
| **トレードオフの明示** | メリット・デメリットを明文化し、受容する制約を記録 |
| **測定可能な条件** | 「速い」「使いやすい」ではなく、具体的な完了条件を書く |
| **実装中立** | 可能な範囲で What/Why を中心に、How は設計に委ねる |

### spec の新規作成

テンプレートから spec をコピーして作成するには、以下を実行してください。

```bash
npm run spec:new <スラッグ>
```

例:

```bash
npm run spec:new feature-auth
# → spec/20260308-feature-auth/spec.md が作成される（日付は実行日）
```

---

## レビュー品質ゲート

PR 作成前に [.cursor/rules/pr-quality-gates.mdc](../.cursor/rules/pr-quality-gates.mdc)（R1–R10）を満たす。要点は [AGENTS.md](../AGENTS.md) の「レビュー品質ゲート」にもある。

- **反証テスト**: 変えた振る舞いを戻すと落ちるテストを書き、PR 本文の表に載せる
- **確定経路**: 触った入力欄の保存経路を列挙し、正常・拒否の両方をテスト（`Frontend/test-utils/commit.ts`）
- **変異テスト**: `cd Frontend && npm run test:mutation:changed -- --base origin/main`
  - `utility/**` の変更行: Survived / NoCoverage は CI 失敗
  - 他パス: 報告のみ。未検出は PR 本文でトリアージ
- **PR 本文**: `反証テスト` / `確定経路` / `変異テスト（変更行）` / `既存テストの変更` / `触れないファイル` が必須（欠落・空・テンプレートの TODO 表／コードブロック内 TODO・「該当なし:」に理由なし は `.github/scripts/check_pr_body.py` が失敗）。ローカル: `PR_BODY='...' python3 .github/scripts/check_pr_body.py` / `python3 .github/scripts/check_pr_body.py --self-test`
- **表示丸め**: 非テストコードで `toFixed(0)` / `toFixed()` 禁止。高度などは `formatDisplayWholeNumber`。TCPA 秒表示は `formatTcpaSecondsLabel`（`|v|≥1e21`→`String(v)`、それ以外は `Math.round(|v|)`＋`r≥2^53` は BigInt、負なら `-`）。ピンしたケースと多数値サンプルで旧 `toFixed(0)` と一致（全 IEEE 網羅ではない）。`floor(|v|+0.5)` や BigInt なし版に戻すとテストが落ちる

## 関連ドキュメント

- [project_wide.mdc](../.cursor/rules/project_wide.mdc) — プロジェクト共通ルール
- [pr-quality-gates.mdc](../.cursor/rules/pr-quality-gates.mdc) — PR 品質ゲート（R1–R10）
- [Backend README](../Backend/README.md)
- [Frontend README](../Frontend/README.md)
- [20261129-review-quality-gates](../spec/20261129-review-quality-gates/spec.md) — 本ゲートの spec
