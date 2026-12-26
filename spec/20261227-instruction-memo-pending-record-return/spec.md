# InstructionMemo pending RECORD の A→B→A 復帰（spec-76）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親インデックス**: [spec/spec.md Phase 2-6](../spec.md)
- **先行 spec**: [20261227-instruction-memo-rehydration](../20261227-instruction-memo-rehydration/spec.md)（spec-75）
- **親子 spec**: [20260326-instruction-memo-radar-label](../20260326-instruction-memo-radar-label/spec.md)
- **関連 Issue**: [#54](https://github.com/Futty93/Horus/issues/54)

## 概要

spec-75 で `handleRecord` は `await postAtcClearance` の前に選択世代 `recordGen` をキャプチャし、完了時に `selectGenRef.current !== recordGen` なら結果を捨てる。A→B→A（A の RECORD が pending）では世代が 2 回進むため、A 自身への成功 POST も捨てられ、復帰時の初回取得の古い `atcClearance` が Recorded memo に残る（ポールは memo を更新しない）。完了した RECORD の適用判定を**選択コールサイン**に切り替え、A に戻っていれば成功結果を載せる。

## 背景・課題

### 現状（spec-75 後）

- 切替 A→B 中の pending RECORD は世代不一致で stamp / `setMemo` しない（T-R4b / T-R4c）。
- 同一選択中の RECORD は遅延初回取得より優先（`recordedGenRef`）。

### 課題（Problem Statement）

- A で RECORD → 切替 B → 再び A（POST まだ pending）のとき、世代チェックが A の成功結果まで捨てる。
- 復帰 fetch が古い memo を出し、ポールでは直らない。

### なぜ今か（Motivation）

spec-75 の世代ガードが A→B レースは直すが、往復復帰では過剰に捨てる。製品 UX の残りギャップ。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: 完了した RECORD の適用は**選択コールサイン**で決める（世代ではない）。await 前に `recordCallsign` をキャプチャし、最新選択は `selectedCallsignRef` に保持（クロージャの `callsign` は古い）。await 後は `selectedCallsignRef.current === recordCallsign` のときだけ適用。成功時は `recordedGenRef.current = selectGenRef.current`（**現在**の世代）のうえ、従来どおり `setMemo` / `setDrafts`。失敗かつ A が再選択中なら既存エラー文言を出す。初回 fetch の世代ガードは維持。
2. **D2**: A→B は不変（B を上書きしない、B の pending 初回 fetch は水和する、A の失敗 POST で B にエラーを出さない）。A→B→A: 復帰 fetch のあとに POST 成功 → 記録値を表示。POST 成功のあとに遅い復帰 fetch → 古い `atcClearance` で記録 memo を上書きしない。選択解除→再選択 A は復帰と同じ。ポールと下書き挙動は不変。
3. **D3**: 変更は `instructionMemo.tsx` / `instructionMemo.test.tsx` / docs のみ。Backend / API 変更なし。POST 後の refetch なし。記録軸表示規則は不変。`Frontend/utility/**` を触ったら mutation ゲート対象。
4. **D4**: Jest T-R7 / T-R7b / T-R7c / T-R7d。既存 T-R1〜T-R6・T-R4b・T-R4c は無変更で通す。`npm test`（Jest）/ lint / typecheck / build。mutation 変更行 0 Survived / 0 NoCoverage。`Stryker disable` / `eslint-disable` / `@ts-ignore` / `@ts-expect-error` / `.skip` / `as any` / allow-list / `<input type="number">` 禁止。コードコメントは one-line why のみ。
5. **D5**: 本 spec、先行 rehydration への follow-up 注記、`spec/spec.md` の 2-6 + 変更履歴、`Frontend/README.md` InstructionMemo 節（ルート / Backend README は事実が変わらなければ触らない）。wiki は bot store のみ。Controller 1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **案 A**: 世代チェックを「戻ってきたら再適用」に拡張。却下: コールサイン一致の方が意図が直接で、世代二重加算の特例が不要。
- **案 B**: POST 成功後に location を refetch。却下: D3（refetch なし）とポール非更新の契約を崩す。

### トレードオフ（Trade-offs）

- **メリット**: 往復復帰でも pending RECORD の成功／失敗が選択機に正しく載る。A→B の保護は維持。
- **デメリット / 受容**: 他クライアント更新は従来どおり再選択または RECORD までパネルに出ない。

---

## 完了条件（Success Criteria）

- [x] A→B→A で POST 成功（復帰 fetch 後）が記録値を Recorded memo に出す（T-R7）
- [x] 遅い復帰 fetch が POST 成功後の記録 memo を上書きしない（T-R7b）
- [x] A→B→A で POST 失敗が A にエラーを出す（T-R7c）
- [x] A→B で POST 失敗が B にエラーを出さない（T-R7d）
- [x] 既存 T-R1〜T-R6 / T-R4b / T-R4c が通る
- [x] Frontend lint / test / typecheck / build
- [x] `npm run test:mutation:changed` で Survived / NoCoverage 0

---

## 影響範囲

- **Frontend/components/instructionMemo.tsx**: `selectedCallsignRef` + RECORD 適用をコールサイン判定に変更
- **Frontend/components/instructionMemo.test.tsx**: T-R7 / T-R7b / T-R7c / T-R7d
- **spec / Frontend README**: 本 spec・先行 follow-up・2-6 索引

---

## 実装計画

### Phase 1（本スライス）

1. `selectedCallsignRef` を選択 effect で更新。
2. `handleRecord` は await 前に `recordCallsign`、完了時はコールサイン一致で適用；成功時 `recordedGenRef = selectGenRef.current`。
3. Jest・docs・スクショ。

---

## 検証

- [x] `cd Frontend && npm test -- --testPathPattern=instructionMemo`
- [x] lint / typecheck / build
- [x] mutation changed lines
- [x] Controller サイドパネル手動スクショ

---

## 未解決事項（Unresolved Questions）

- なし（POST 認証・不一致ハイライト・日本語ロケールは親 2-6 の後回し／任意のまま）。

---

## 関連ドキュメント

- [spec/20261227-instruction-memo-rehydration/spec.md](../20261227-instruction-memo-rehydration/spec.md)
- [spec/20260326-instruction-memo-radar-label/spec.md](../20260326-instruction-memo-radar-label/spec.md)
- [spec/spec.md](../spec.md)
- [Frontend/README.md](../../Frontend/README.md)（InstructionMemo）
