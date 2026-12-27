# 加重交通ミックス Operator UI（auto-spawn templateWeights）— ロードマップ 5-4 Frontend スライス（spec-98 / #67）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Backend [20261227-weighted-traffic-mix-backend](../20261227-weighted-traffic-mix-backend/spec.md)、Operator UI [20261227-auto-spawn-operator-ui](../20261227-auto-spawn-operator-ui/spec.md)
- **リポジトリ配置**: `spec/20261227-weighted-traffic-mix-ui/spec.md`
- **前提 main**: `e7db051a46fe6d90d9e6396a579b6429584a6e08`
- **スロット**: Frontend 中心。`Backend/**`・`Frontend/types/api.generated.ts`・`openapi.json`・Controller・サンプルシナリオは触らない。

## 概要

Operator の AUTO SPAWN パネルにテンプレートごとの加重（1..10）コントロールを追加する。既定はすべて 1 で、そのとき start ボディは今日とバイト同一（`templateWeights` キー省略）。status に `templateWeights` があるときだけ実行中ミックスを表示する。

## 背景・課題

### 現状

- Backend は任意 `templateWeights` を受け付けるが、Operator UI から送れない。

### 課題（Problem Statement）

- 訓練者がテンプレート比率をパネルから設定・確認できない。

### なぜ今か（Motivation）

spec-97（加重 Backend）が main に入り、Operator UI が残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: 選択中テンプレートごとに WEIGHT `<select>`（1..10、既定 1）。`input type="number"` 禁止。テンプレごとの accessible label。
2. **D2**: すべて 1 のとき start ボディは `templateWeights` 省略（今日と同一）。いずれかが非 1 なら `templates` と同順で送る。テンプレセット変更時は残存 callsign の weight を継承し、新規は 1。
3. **D3**: status に `templateWeights` があるとき STATUS に `A×3 B×1` 形式を表示。欠如時は表示不変。Frontend のみ。クライアント start body 型は必要なら `number[]` を最小拡張。
4. **D4**: Jest（全 1 でキーなし・非既定で整列送信・選択変更の継承・status 有無）。既存テスト不変。mutation utility 変更行 Survived/NoCoverage = 0。
5. **D5**: 本 spec・`spec/spec.md` 5-4 → ✅（Backend + Operator UI）・変更履歴・Frontend/README・ルート README・1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **数値 input**: D1 により不採用。
- **常に templateWeights を送る**: 省略時バイト互換のため不採用。

### トレードオフ（Trade-offs）

- **メリット**: Backend 加重を UI から操作でき、既定操作は従来どおり。
- **デメリット**: STATUS のミックス表示は index 文字ラベル（callsign ではない）。status DTO にテンプレ識別子が無いため。

---

## 完了条件（Success Criteria）

- [x] テンプレごとの WEIGHT select（1..10・既定 1）
- [x] 全 1 で start body から `templateWeights` 省略
- [x] 非既定で整列送信・セット変更で継承
- [x] status 有無の表示
- [x] Frontend ゲート / mutation 0
- [x] README / roadmap / 本 spec / スクショ

---

## 影響範囲

- **Frontend**: `autoSpawnTemplateWeights.ts`、`autoSpawn.ts`、`autoSpawnPanel.tsx`、README、テスト
- **spec**: 本ファイル、`spec/spec.md` 5-4 行・変更履歴
- **触れない**: Backend、生成型、openapi、sampleScenarios、operator page、rewrites、Controller

---

## 検証

- [x] `cd Frontend && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed`
- [x] `cd Backend && ./gradlew test`
- [x] `python3 .github/scripts/check_pr_body.py --diff`
