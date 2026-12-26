# 定期自動スポーン難易度プリセット（AUTO SPAWN DIFFICULTY）— ロードマップ 5-4 Frontend（spec-83 / #67）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Operator UI [20261227-auto-spawn-operator-ui](../20261227-auto-spawn-operator-ui/spec.md)
- **リポジトリ配置**: `spec/20261227-auto-spawn-difficulty-presets/spec.md`
- **前提 main**: `17b8018993b0f7636f148583158909d050188724`
- **スロット**: Frontend 中心。`Backend/**`・`Frontend/types/api.generated.ts`・`openapi.json`・`utility/api/autoSpawn.ts`・`utility/scenario/autoSpawnTemplates.ts`・`sampleScenarios.ts`・`app/operator/page.tsx`・`backendRewrites.mjs`・Controller は触らない。

## 概要

Operator の AUTO SPAWN パネル先頭に DIFFICULTY `<select>`（EASY / NORMAL / HARD / CUSTOM）を追加する。プリセットは interval と cap の選択値だけを書き換え、API は START / RESTART / APPLY 時にだけ送る。状態表示（STATUS 領域）は実行中の値を示し、select を変えても APPLY するまで反映されない。

## 背景・課題

### 現状

- AUTO SPAWN は interval / maxAircraft / template set を個別に選ぶ。難易度ラベルでの一括調整がない。

### 課題（Problem Statement）

- 訓練者が「易しい／普通／難しい」でトラフィック量を素早く切り替えられない。

### なぜ今か（Motivation）

5-4 の API + Operator UI（spec-79 / spec-80）が入り、#67 の残りが難易度プリセット UI。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: DIFFICULTY を最初のコントロールに置く。EASY = 120 s / cap 5。NORMAL = 60 s / cap 10（既定）。HARD = 30 s / cap 20。CUSTOM は手編集用。
2. **D2**: プリセット選択は interval / cap の select だけ更新し API は呼ばない。interval / cap の手変更は CUSTOM。CUSTOM 選択時は現値を維持。テンプレートセットは独立。START / RESTART / APPLY は現行どおり選択値を送る。既定 NORMAL の初回 start body は今日と同じ（60, 10, STAR、seed なし）。ポーリングは select を上書きしない。飛行中 disable は維持。**STATUS 領域は実行中の値を示し、APPLY するまで select 変更は反映されない。**
3. **D3**: Operator の `AutoSpawnPanel` のみ。`<select>` のみ（`input type="number"` 禁止）。写像は `Frontend/utility/scenario/autoSpawnDifficultyPresets.ts` + テスト。
4. **D4**: Jest（プリセット表・非一致→CUSTOM・既定 NORMAL/60/10・HARD→30/20 START・手変更→CUSTOM・EASY→120/5）。既存 panel / layout / rewrite テストは不変。mutation utility Survived/NoCoverage = 0。knip 無視なし。
5. **D5**: 本 spec・roadmap 5-4・変更履歴・README・wiki・1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **プリセット選択で即 START**: 誤操作のリスクのため不採用（select のみ更新）。
- **数値 input**: D3 により不採用。

### トレードオフ（Trade-offs）

- **メリット**: 難易度ラベルで間隔と上限を一括設定できる。
- **デメリット**: STATUS と select が一時的に食い違う（APPLY まで）。意図どおり。

---

## 完了条件（Success Criteria）

- [x] DIFFICULTY select（EASY / NORMAL / HARD / CUSTOM）がパネル先頭
- [x] プリセット写像 utility + テスト
- [x] 手変更→CUSTOM、CUSTOM は現値維持、API は START/APPLY のみ
- [x] STATUS は実行中値（APPLY まで select 変更を反映しない）
- [x] Frontend ゲート / mutation 0 / knip
- [x] README / roadmap / 本 spec / スクショ

---

## 影響範囲

- **Frontend**: `autoSpawnDifficultyPresets.ts`、`autoSpawnPanel.tsx`、README、テスト
- **spec**: 本ファイル、`spec/spec.md` 5-4 行・変更履歴
- **触れない**: Backend、生成型、openapi、autoSpawn API クライアント、templates、sampleScenarios、operator page、rewrites、Controller

---

## 検証

- [x] `cd Frontend && npm ci && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed`（utility 変更行 Survived/NoCoverage = 0）
- [x] `python3 .github/scripts/check_pr_body.py --diff`
