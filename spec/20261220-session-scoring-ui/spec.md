# Operator セッション採点 UI（REPORT に SCORING / DEDUCTIONS）— ロードマップ 5-3 v2 Frontend（spec-60）

## メタデータ

- **Status**: Accepted
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-3（[#66](https://github.com/HorusATC/Horus/issues/66)）、[spec/20261220-session-scoring-api/spec.md](../20261220-session-scoring-api/spec.md)（#189、5-3 v2 Backend / `scoring`）、[spec/20261220-session-report-ui/spec.md](../20261220-session-report-ui/spec.md)（#181、v1 REPORT UI）
- **リポジトリ配置**: `spec/20261220-session-scoring-ui/spec.md`
- **前提 main**: `64d515dd6e48b954d0ac642b4beb200e9ed76128`（#189 マージ後）
- **スロット**: Frontend 表示のみ。`Backend/**`・`Frontend/types/api.generated.ts`・`Frontend/utility/session/sessionRecording.ts`・`Frontend/utility/session/sessionRecording.test.ts`・`Frontend/components/sessionRecordingPanel.tsx`・`Frontend/components/sessionRecordingPanel.test.tsx`・`Frontend/utility/api/session.ts`・`Frontend/app/**`・`.github/**`・`scripts/**` は触らない。
- **API**: 変更なし。既存 `GET /api/session/report` の必須 `scoring` を表示するだけ。

## 概要

5-3 v2 Backend は `SessionReportDto.scoring`（整数スコア・等級 A–F・5 行減点内訳）を返す。本 PR は Operator の折りたたみ REPORT 節に **SCORING** 要約と **DEDUCTIONS** 内訳を足し、API 値を再計算せず表示する。1 PR で 5-3（採点・レポート）を end-to-end で閉じる。

## 背景・課題

### 現状（main `64d515d`）

- Backend: `GET /api/session/report` に必須 `scoring`（`rulesVersion` / `baseScore` / `score` / `grade` / `totalDeduction` / `truncated` / 固定 5 行 `deductions`）。
- Frontend: REPORT は機数・操作・STCA/MSAW の件数と継続秒のみ。採点ブロックは無い。

### 課題（Problem Statement）

- 研究者が Operator 画面でスコア・等級・減点根拠を一目で確認できない。
- `scoring.truncated` 時の「スコアは上界」注意が UI に無い。

### なぜ今か（Motivation）

v2 API が main に入った。表示は既存 `sessionReportSection.tsx` への加算だけで、パーサ・パネル・生成型・Backend を変えずに完結する。

---

## 方針

### 決定方針（Decision）— PdM D1–D5 すべて確定

1. **D1 SCORING 要約**: `ReportBody` 内、`AS OF SIM`（と既存 `TRUNCATED`）の直後・`AIRCRAFT` KPI の前に `SCORING (RULES ${rulesVersion})`・`SCORE ${score} / ${baseScore}`・等級バッジ・`TOTAL DEDUCTION`・（`scoring.truncated` 時）上界警告を置く。`data-testid="session-scoring-summary"`。
2. **D2 DEDUCTIONS 内訳**: 常に API 順の 5 行（WHITE / RED / SEP / MSA / LOW）を 2 行レイアウトで表示。ゼロ点行は `opacity-60`。フッタに `TOTAL`。`data-testid="session-scoring-deductions"`。
3. **D3 表示専用**: 純関数ヘルパはモジュールスコープ。スコア／等級をクライアントで再計算しない。`// Stryker disable` は追加しない。
4. **D4 テストとスクショ**: `sessionReportSection.test.tsx` で要約・5 等級・5 行内訳・truncated 警告・非 ready 非表示を固定。Frontend 全チェック通過。Operator 1440×900 で REPORT 展開スクショ。
5. **D5 Docs**: 本 spec・`spec/spec.md` 5-3 ✅・Frontend / ルート README。触れないパスは上記スロットどおり。

### 等級バッジ（コントラスト）

文字は常に `text-atc-text font-bold`。区別は border / background:

| grade | class |
|-------|--------|
| A | `border-atc-accent-hover` |
| B | `border-atc-text/70` |
| C | `border-atc-warning` |
| D | `border-atc-danger` |
| F | `bg-atc-danger/20 border-atc-danger` |

### truncated 文言

- トップレベル `truncated`: 既存どおり件数・秒の下界。
- `scoring.truncated`: `LOWER-BOUND DATA — DEDUCTIONS MAY BE UNDERSTATED; SCORE IS AN UPPER BOUND.`（欠落イベントは減点を過小評価するため、スコアは上界）。

### 検討した他案（Alternatives Considered）

- **4 列テーブル**: Operator 右パネルが狭い。不採用（2 行レイアウト）。
- **クライアントで score/grade 再計算**: API とずれる危険。不採用（D3）。
- **ゼロ点行を隠す**: 規則の透明性が落ちる。不採用（常時 5 行 + dim）。

### トレードオフ（Trade-offs）

- **メリット**: 既存 REPORT に収まり、API 契約を変えず 5-3 が閉じる。
- **デメリット**: 減点ゼロでも 5 行分の縦スペースを取る（透明度で目立たせない）。

---

## 完了条件（Success Criteria）

- [x] 本 spec（Accepted）がコミットされている
- [x] REPORT ready 時に SCORING / DEDUCTIONS が表示され、loading / no-session / unavailable では出ない
- [x] API の score / grade / deductions をそのまま表示（再計算なし）
- [x] `sessionReportSection.test.tsx` が D4 を固定
- [x] Frontend `test` / `typecheck` / `lint` / `prettier --check` / `build` / `knip` が通る
- [x] README（Frontend / ルート）と `spec/spec.md` 5-3 を更新

---

## 影響範囲

- **Frontend**: `components/sessionReportSection.tsx` / `.test.tsx`
- **Docs**: `Frontend/README.md`、ルート `README.md`、`spec/spec.md`、本 spec
- **触らない**: Backend、生成型、`sessionRecording*`、`sessionRecordingPanel*`、`utility/api/session.ts`、`Frontend/app/**`、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本 PR）

1. 本 spec を Accepted でコミット
2. SCORING / DEDUCTIONS UI + ヘルパ
3. テスト・README / `spec/spec.md`・スクショ

### 後続

- なし（5-3 end-to-end 完了）。永続化・リプレイは別ロードマップ。
