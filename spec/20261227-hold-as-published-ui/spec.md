# Hold AS PUBLISHED UI — ロードマップ 3-2 Frontend（spec-93）

## メタデータ

- **Status**: Done（Frontend UI）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-2（[#56](https://github.com/HorusATC/Horus/issues/56)）、Backend AS PUBLISHED API [20261227-hold-as-published-api](../20261227-hold-as-published-api/spec.md)（spec-81）
- **リポジトリ配置**: `spec/20261227-hold-as-published-ui/spec.md`
- **スロット**: Frontend（SelectFixMode AS PUBLISHED チェックボックス・Hold クライアント）。Backend / OpenAPI / 生成型は触らない。

## 概要

Operator の HOLD フォームに任意の **AS PUBLISHED** チェックボックスを追加し、オン時は `holdAtFix` 経由で `{ fixName, asPublished: true }`（＋任意 EFC/EAT）だけを送る。入方向・旋回・レグの明示フィールドは省略し、Backend の公示ホールディング解決に委ねる。オフ時のリクエスト本体は現行とバイト同一。

## 背景・課題

### 現状

- Backend（spec-81）は `HoldRequestDto.asPublished` と `ProcedureCatalog.findPublishedHoldByFix` を提供済み。明示フィールドは常に公示より優先する。
- Frontend の `SelectFixMode` は入方向・旋回・レグを常にプリフィルして送信するため、AS PUBLISHED 経路を使えない。
- 生成型には既に `asPublished?: boolean` がある。`HoldAtFixParams` と body 組み立てが未対応。

### 課題（Problem Statement）

- 訓練で「AS PUBLISHED」と指示しても、Operator UI から公示パターンをオプトインできない。
- 明示フィールドを送ると Backend は公示を使わない。

### なぜ今か（Motivation）

ロードマップ 3-2 の AS PUBLISHED を Frontend スライスとして完了させる（API は spec-81 済み）。残るのはレグ時間の公式風補正のみ。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 リクエスト**: チェックボックスは既定オフ。オン時 body は `{ fixName, asPublished: true }` ＋入力済み EFC/EAT。`inboundCourseDeg` / `turnDirection` / `leg*` は省略。オフ時は現行とバイト同一。
2. **D2 UI**: オン中は入方向・旋回・レグ入力を無効化。オフに戻すと現行プリフィル既定を復元。CONFIRM / CANCEL / Fix 変更でオフにリセット。
3. **D3 範囲**: Frontend のみ。Backend・OpenAPI・生成型・公示プレビューなし。未公示 Fix は Backend のサイレントフォールバック。チェックボックスのみ（`<input type="number">` 禁止）。
4. **D4 テスト**: Jest（`holdAtFix` の asPublished / 省略 / 非チェック同一 / EFC+EAT、SelectFixMode のトグル・無効化・リセット）。既存 SelectFixMode テストは変更しない。変更行の Frontend 変異ゲート緑。
5. **D5 文書**: 本 spec・`spec/spec.md` 3-2（🔄 維持・風補正残り）・Frontend / Backend / root README・stale 注記修正・session wiki。

### 検討した他案（Alternatives Considered）

- **案 A**: 公示値を UI にプレビューして明示フィールドへ埋める — Backend 優先規則と二重化し、未公示 Fix の扱いが複雑になるため不採用。
- **案 B**: `<input type="number">` — リポジトリ規則で禁止。チェックボックスで足りる。

### トレードオフ（Trade-offs）

- **メリット**: Backend 契約を変えず、オフ時は従来 Hold と同一。明示フィールド優先の契約を UI が壊さない。
- **デメリット / 受容する制約**: 公示プレビューなし。未公示 Fix はサイレントに従来既定。レグ時間の公式風補正は未実装。

---

## 完了条件（Success Criteria）

- [x] AS PUBLISHED オンで `asPublished: true` を送り、入方向・旋回・レグを省略する
- [x] オフ時の body は現行と同一
- [x] オン中は該当入力が無効。オフ復帰でプリフィル既定。CONFIRM / CANCEL / Fix 変更でオフ
- [x] EFC / EAT はオン時も送信できる
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `flightPlan.ts`、`selectFixMode.tsx`、関連テスト
- **ドキュメント**: 本 spec、`spec/spec.md`、Frontend / Backend / root README、stale 子 spec 注記
- **非対象**: `Backend/**`、`openapi.json`、`api.generated.ts`、公示プレビュー、風補正

---

## 実装計画

### Phase 1（本スライス / spec-93）

- Hold クライアント・HOLD チェックボックス・テスト・文書・視覚確認

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build`（Frontend）
- [x] `npm run test:mutation:changed -- --base origin/main`（変更 utility 行）
- [x] `./gradlew test`（Backend・非変更の回帰）
- [x] PR 本文 `check_pr_body.py --diff`
- [x] 1440×900 Operator スクリーンショット（HOLD + AS PUBLISHED チェック・入力無効）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 3-2
- [20261227-hold-as-published-api](../20261227-hold-as-published-api/spec.md)
- Issue [#56](https://github.com/HorusATC/Horus/issues/56)
