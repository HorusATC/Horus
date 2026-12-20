# Mach 数指示 UI — ロードマップ 3-5 Frontend（spec-58）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-5（[#59](https://github.com/HorusATC/Horus/issues/59)）、Backend [20261220-mach-speed-instruction-api](../20261220-mach-speed-instruction-api/spec.md)

## 概要

Operator の航空機制御パネルで速度指示モードを GS / IAS / MACH の 3 択にし、Mach 数（0.40–0.99）を送信・表示できるようにする。Backend の `instructedMach` / `instructedVector.mach` 契約に Frontend を揃える。

## 背景・課題

### 現状

- Operator は IAS チェックボックスで GS/IAS のみ切替可能。
- Backend は既に `instructedMach` と `instructedVector.mach` を提供している。

### 課題（Problem Statement）

- 高高度訓練向けの Mach 指示を UI から出せない。
- アクティブな Mach がデータブロックにもパネルにも見えない。

### なぜ今か（Motivation）

ロードマップ 3-5 Backend（spec-57）が完了し、Frontend UI が残スライス。

---

## 方針

### 決定方針（Decision）

1. **D1**: `speedAsIndicatedAirspeed` を `speedMode: "GS"|"IAS"|"MACH"` に置き換え。Mach 下書きは整数速度下書きと分離。`machInstructionInput.ts` でパース・整形・矢印ステップ。
2. **D2**: `controlAircraft` がモード別ペイロードを送る。位置ポーリングで `instructedMach` を `Aircraft` に載せる。
3. **D3**: 選択時にモード同期。成功時レーダーへ IAS/Mach を相互排他で反映。データブロック同一スロットに `M78` 表示。
4. **D4**: テスト・Stryker（utility）・lint・build・Operator 1440×900 スクショ。
5. **D5**: 本 spec・roadmap・README・PR。

### 検討した他案（Alternatives Considered）

- **案 A**: `NumericTextInput` へ Mach 欄を寄せる — blur 確定と EXECUTE 検証が食い違うため不採用。
- **案 B**: IAS チェック＋別 Mach 欄 — 3 モード相互排他が崩れるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: Backend 契約と UI が一致し、高高度指示が訓練可能。
- **デメリット / 受容する制約**: Mach 送信時も Backend 必須の整数 `instructedGroundSpeed` を送る（下書きが無効なら現在値へフォールバック）。

---

## 完了条件（Success Criteria）

- [x] 3-way Speed mode（GS / IAS / MACH）と Mach 入力・検証・Arrow ステップ
- [x] GS/IAS/MACH の POST ペイロードとポーリング `instructedMach`
- [x] Active: M0.78 表示とデータブロック `M78`
- [x] テスト / lint / build / Stryker（utility 変更）通過
- [x] Operator 1440×900 スクショ

---

## 影響範囲

- **Frontend context / ControlAircraft / radarCanvas**: 速度モードと Mach 状態
- **Frontend API / Aircraft / drawAircraft**: ペイロード・ポーリング・データブロック
- **ドキュメント**: Frontend README、roadmap 3-5、本 spec

---

## 実装計画

### Phase 1（本スライス）

- UI・API・ポーリング・データブロック・テスト・docs

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build`（Frontend）
- [x] Stryker on modified `Frontend/utility/**`（0 Survived / 0 NoCoverage）
- [x] Operator 手動確認（Mach 0.78 → Active + M78）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で確定）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 3-5
- [spec/20261220-mach-speed-instruction-api](../20261220-mach-speed-instruction-api/spec.md)
- [spec/20261017-indicated-airspeed-instruction](../20261017-indicated-airspeed-instruction/spec.md)
- Issue [#59](https://github.com/HorusATC/Horus/issues/59)
