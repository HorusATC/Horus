# ロードマップ／子 spec の実装状況整合（spec-74）

## メタデータ

- **Status**: Done（docs only）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **親 / 関連**: [spec/spec.md](../spec.md)、子 [20260509-phase4-conflict-pair-ui-alerts](../20260509-phase4-conflict-pair-ui-alerts/spec.md)、[20260509-phase5-simulation-speed](../20260509-phase5-simulation-speed/spec.md)、[20260509-phase3-squawk-assignment-display](../20260509-phase3-squawk-assignment-display/spec.md)、[20260326-instruction-memo-radar-label](../20260326-instruction-memo-radar-label/spec.md)、[20261206-session-recording](../20261206-session-recording/spec.md)
- **リポジトリ配置**: `spec/20261227-roadmap-reconciliation/spec.md`
- **スロット**: Docs only。`Backend/**`・`Frontend/**`（コード）は触らない。

## 概要

`main` 上ですでに実装済みの機能に対し、`spec/spec.md` のロードマップ行と陳腐化した子 spec の Status／チェックボックスが「未着手／Draft」のまま残っている。コード照合のうえ文書だけを現状に合わせ、関連 Issue の Close 可否を PR 本文に明示する。

## 背景・課題

### 現状（変更前 / `e3b383b1`）

- 4-2 は ⬜、4-3 は 🔄 だが、`selectedAircraftConflictsPanel.tsx` / `separationViolationAlerts.tsx` と子 spec Done が存在する。
- 3-1・5-1 は「着手用」表記のままだが、API・UI・統合テストが揃っている。
- 2-6 はコア（POST `atc-clearance`・メモ行・閾値消去）はあるが、InstructionMemo の再水和など残りがある。
- 5-2 はロードマップ上すでに Done。
- Issue #83 / #91 / #43 / #66 / #65 / #57 / #58 はマージ済み PR でスコープ充足。#67 は難易度／トラフィック量／自動スポーン間隔が未実装のためオープン維持。

### 課題（Problem Statement）

- 索引と実装が食い違うと、次の着手判断と Issue Close が誤る。

### なぜ今か（Motivation）

製品コードを変えずに文書だけ直せば、後続の機能 PR が正しいギャップから始められる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `spec/spec.md` の該当行を証拠付きで更新。2-6 は残りがある限り ✅ にしない。子 spec 3 本の Status／チェックボックスをコード照合で更新。
2. **D2**: Docs only。`Backend/**`・`Frontend/**` のコードパスは差分ゼロ。
3. **D3**: PR 本文に証拠表と `Closes #83` 等（#67 は閉じない）。
4. **D4**: テスト追加なし。markdown リンクと `check-doc-facts` が通ること。
5. **D5**: `spec/spec.md` 変更履歴行と bot wiki セッションノート。

### 検討した他案（Alternatives Considered）

- **2-6 を ✅ にする**: InstructionMemo の Recorded memo が機体切替時に `atcClearance` から再水和されないため不採用。
- **#67 を Closes**: 難易度／トラフィック量／自動スポーン間隔が未実装のため不採用。

### トレードオフ（Trade-offs）

- **メリット**: ロードマップが実装の単一索引として再び信頼できる。
- **デメリット**: 手動検証チェックや Should 項目は未完のまま残る（事実どおり）。

---

## 完了条件（Success Criteria）

- [x] `spec/spec.md` の 4-2 / 4-3 / 2-6 / 3-1 / 5-1 / 5-2（および関連ギャップ・2-3 スクオーク文言・推奨着手順の陳腐化）がコード事実と一致
- [x] 指定 3 子 spec の Status／Success Criteria がコード照合済み
- [x] PR 本文が `check_pr_body.py --diff` を通過し、`## 触れないファイル` が Backend/**・Frontend/** をカバーしつつ変更ファイルを列挙しない
- [x] `Closes` 行はスコープ充足の Issue のみ。#67 はオープン維持を本文で説明
- [x] 変更履歴行と wiki ノートを追加

---

## 影響範囲

- **対象**: `spec/spec.md`、上記子 spec、本 spec
- **触れない**: `Backend/**`、`Frontend/**`（コード）、製品 README（ステータス陳腐化が無ければ）

---

## 実装計画

### Phase 1（本スライス / spec-74）

1. 各項目をコードで照合（ファイル／API／テスト存在）。
2. ロードマップ・子 spec・本 spec を更新。
3. PR を開き CI 緑を確認。

---

## 検証

- [x] `python3 .github/scripts/check_pr_body.py --diff`（PR 本文）
- [x] `node scripts/check-doc-facts.mjs`
- [x] `git diff --stat origin/main -- Backend Frontend` が空（コード）

---

## 未解決事項（Unresolved Questions）

- なし（本スライスは文書のみ）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md)
- Issue Close 根拠 PR: #201（#83）、#198（#91）、#197（#43）、#180/#181/#189/#190（#66）、#169/#179（#65）、#182/#183（#57）、#193/#194（#58）
