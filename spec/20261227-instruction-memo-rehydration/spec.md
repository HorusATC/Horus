# InstructionMemo Recorded memo の機体切替再水和（spec-75 / 2-6 残り）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親インデックス**: [spec/spec.md Phase 2-6](../spec.md)
- **親子 spec**: [20260326-instruction-memo-radar-label](../20260326-instruction-memo-radar-label/spec.md)
- **関連 Issue**: [#54](https://github.com/Futty93/Horus/issues/54)

## 概要

Controller の `InstructionMemo` で「Recorded memo」が **RECORD 成功時のみ** ローカル state に載り、コールサイン切替では `currentState` だけがクリアされていた。そのため前機の Recorded memo が残る。選択機の `GET /api/aircraft/location/all` 初回取得の `atcClearance`（`InstructedVectorDto`）から Recorded memo を再水和し、選択に追従させる（表示のみ。POST / 下書き挙動は変えない）。

## 背景・課題

### 現状

- RECORD 成功で `memo` をセットする。
- コールサイン変更 effect は `currentState` を即 `null` にするが `memo` は触らない。
- location レスポンスには機体ごとの `atcClearance` が既にある（レーダー管制メモ行のソース）。

### 課題（Problem Statement）

- 機体 A → B 切替後も A の Recorded memo が表示される。
- B にサーバ上の `atcClearance` があってもパネルの Recorded memo に出ない。

### なぜ今か（Motivation）

2-6 コア（POST・レーダー行・閾値消去）は済み。ロードマップ上の残りのうち **Recorded memo 再水和** が最後の製品 UX ギャップ（認証・任意拡張は後回し）。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: コールサイン変更時、`memo` を `currentState` と同時に即クリア。同じ初回 `fetchSelectedAircraftLocation` で新機の `loc.atcClearance` から `memo` をセット。`null` / 欠落なら `memo` は null（ブロック非表示）。
2. **D2**: 既存の `cancelled` ガードを再利用し、前機の遅延取得が `memo` を上書きしない。同一選択中の成功 RECORD は、遅延した初回取得より優先する。RECORD の `await postAtcClearance` の**前**に選択世代をキャプチャし、POST 成功時点で世代が変わっていれば `recordedGenRef` の stamp と `setMemo` を行わない（切替中に飛んでいた前機の POST が新機の memo を汚さない／新機の初回水和を阻害しない）。
3. **D3**: 表示のみ。下書きと `POST /api/aircraft/{callsign}/atc-clearance` は不変。`Backend/**`・API 変更なし。Recorded memo は **記録済み軸のみ**表示（`atcClearanceMemoLine.ts` と同じ規則: 高度 ≥ 100、針路 > 0、地速 > 0。値が 0 の軸はスキップ）。**初回取得のみ**水和し、3 秒ポーリングでは `memo` を更新しない。
4. **D4**: Jest は `Frontend/components/instructionMemo.test.tsx`。lint 0 warnings / `tsc --noEmit` / build / mutation（変更行）0 Survived・0 NoCoverage（utility ブロッキング）。`Stryker disable` / `eslint-disable` / `@ts-ignore` / `@ts-expect-error` / `.skip` / `as any` / allow-list / `<input type="number">` 禁止。コードコメントは one-line why のみ。
5. **D5**: Controller サイドパネルの 1440×900 スクショ（記録済み機 → 他機切替で memo が追従）。ドキュメント: 本 spec、親 [20260326](../20260326-instruction-memo-radar-label/spec.md)、[spec/spec.md](../spec.md) の 2-6（および陳腐化していた 3-1b）、必要なら README。

### 検討した他案（Alternatives Considered）

- **案 A**: 3 秒ポーリングでも `atcClearance` から `memo` を同期。却下: RECORD 直後のローカル値と競合しやすく、本スライスは表示再水和に限定。
- **案 B**: Backend 新エンドポイント。却下: location の `atcClearance` で足りる。

### トレードオフ（Trade-offs）

- **メリット**: 選択機と Recorded memo が一致し、レーダー管制メモ行と同じデータソースをパネルでも使う。
- **デメリット / 受容する制約**: 他クライアントが更新したクリアランスは、再選択（または RECORD）までパネルの Recorded memo に反映されない。

---

## 完了条件（Success Criteria）

- [x] A→B 切替で B の `atcClearance` が Recorded memo に出る
- [x] `atcClearance` が null の機では Recorded memo が隠れる
- [x] 前機の遅延初回取得は切替後の memo を上書きしない
- [x] 切替後の RECORD は遅延初回取得より優先される
- [x] 切替前に開始した pending RECORD の POST 成功が、新機の水和済み memo を上書きしない（T-R4b）
- [x] 同上 POST 成功が新機の初回 fetch 待ち中に stamp して水和を阻害しない（T-R4c）
- [x] 3 秒ポールは Recorded memo を変えない
- [x] Frontend lint / test / typecheck / build が通る
- [x] `npm run test:mutation:changed` で Survived / NoCoverage 0（utility ゲート）

---

## 影響範囲

- **Frontend/components/instructionMemo.tsx**: 切替時クリア + 初回 `atcClearance` 水和 + RECORD 優先 ref
- **Frontend/utility/aircraft/atcClearanceMemoLine.ts**: 記録軸 predicate の export（表示と共有）
- **Frontend/components/instructionMemo.test.tsx**: 再水和シナリオ
- **spec / README**: 2-6・3-1b・本 spec

---

## 実装計画

### Phase 1（本スライス）

1. コールサイン effect で `setMemo(null)` と初回水和。
2. 選択世代 ref（`selectGenRef` / `recordedGenRef`）で RECORD 優先；`handleRecord` は await 前に世代をキャプチャし、切替後の POST 成功では stamp / `setMemo` しない。
3. Recorded memo 行を記録軸ルールで整形（0 軸はスキップ）。
4. Jest・docs・スクショ。

---

## 検証

- [x] `cd Frontend && npm test -- --testPathPattern=instructionMemo`
- [x] lint / typecheck / build
- [x] mutation changed lines
- [x] Controller サイドパネル手動スクショ（機体切替）

---

## 未解決事項（Unresolved Questions）

- なし（POST 認証・不一致ハイライト・日本語ロケールは親 2-6 の後回し／任意のまま）。

### Follow-up（spec-76）

A→B→A で pending RECORD の世代チェックが過剰に成功結果を捨てる問題は [20261227-instruction-memo-pending-record-return](../20261227-instruction-memo-pending-record-return/spec.md)（spec-76）で、適用判定を選択コールサインに切り替えて解消。

---

## 関連ドキュメント

- [spec/20260326-instruction-memo-radar-label/spec.md](../20260326-instruction-memo-radar-label/spec.md)
- [spec/spec.md](../spec.md)
- [Frontend/README.md](../../Frontend/README.md)（InstructionMemo）
