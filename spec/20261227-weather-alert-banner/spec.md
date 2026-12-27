# 気象進入アラート・バナー（Frontend）— ロードマップ 6-3（spec-120 / weather-alert-banner）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、進入警報 DTO [20261227-weather-alert](../20261227-weather-alert/spec.md)（spec-91）、レーダー表示 [20261227-weather-alert-display](../20261227-weather-alert-display/spec.md)（spec-92）、MSAW バナー [20261122-msaw](../20261122-msaw/spec.md)
- **リポジトリ配置**: `spec/20261227-weather-alert-banner/spec.md`
- **前提 main**: `c8c6b41a9a2814f65b75a4ef07d1adffb7dfb037`
- **スロット**: Frontend のみ。Backend / OpenAPI / `api.generated.ts` は非変更。並行レーンの `weatherDriftVector*` / `weatherLayer*` は非接触。

## 概要

位置ポールの任意 `weatherAlert` を、Controller / Operator レーダー左上の英語バナーに一覧する。MSAW バナーと同系のポーリングとスタック配置で、既存 STCA / MSAW / Sep バナーと重ならない。

## 背景・課題

### 現状

- `weatherAlert` はデータブロックの `WX` / `WX?` と強度色リングのみ。画面上部バナーは STCA・MSAW・Sep のみ。

### 課題（Problem Statement）

- 複数機のセル侵入・直前進入を一覧できない。
- MSAW と同じ左上帯に置くと重なりうる。

### なぜ今か（Motivation）

DTO とレーダー表示（spec-91 / 92）が main にある。MSAW と同型のバナーで管制画面の警報帯を揃える。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API**: ゼロ変更。既存 `/api/aircraft/location/all` の `weatherAlert` を読む。
2. **D2 helper**: `utility/aircraft/weatherAlertBanner.ts`。有効警報機を抽出、`INSIDE` → `PREDICTED`、同一トリガ内は `EXTREME` → `HEAVY` → `MODERATE`、同点は callsign 昇順。行は `CALLSIGN TRIGGER INTENSITY`（例: `JAL123 INSIDE HEAVY`）。DTO に time-to-entry が無いため時刻は出さない。最大 5 行、超過は `+N more`。警報なしは非表示。
3. **D3 UI**: `components/weatherAlertBanner.tsx`（英語のみ）。`MsawAlertBanner` と同型の location ポール。`/controller` と `/operator` に載せる。MSAW と WX は `radarLeftAlertStack` で縦積み（Controller は MSAW 含む）。INSIDE 行は赤系、PREDICTED 行は琥珀。既存バナー挙動は不変。1440×900 で ConflictSummaryStrip / MSAW / Sep と非衝突。
4. **D4 品質**: 新規コメント禁止。eslint / Stryker disable / allow-list 禁止。`<input type="number">` 禁止。helper・component の Jest。lint / build / 変更行変異 0 Survived / 0 NoCoverage。
5. **D5 文書**: 本 spec、`spec/spec.md`、Frontend / ルート README。

### 検討した他案（Alternatives Considered）

- **API 拡張（time-to-entry）**: D1 で否。DTO が持てば後続で行に足せる。
- **データブロックのみ**: 複数機一覧が弱い。バナーを加算。

### トレードオフ（Trade-offs）

- **メリット**: 既存ポールだけで一覧できる。MSAW と縦積みで重ならない。
- **デメリット**: バナー用に location を追加ポールする（MSAW と同型）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型、気象セル描画・ドリフト、セッション記録 UI、音声

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Frontend `npm test` / `npm run lint` / `npm run build`
- [x] `npm run test:mutation:changed`（utility 変更行 0 Survived / 0 NoCoverage）
- [x] Backend `./gradlew test`（非変更の回帰）
- [x] 本 spec / `spec/spec.md` / README
- [x] Controller 1440×900 スクリーンショット（INSIDE + PREDICTED、可能なら MSAW 併記）

---

## 影響範囲

- **Frontend**: `weatherAlertBanner.ts` / `.tsx`、`radarLeftAlertStack.tsx`、`msawAlertBanner.tsx`（絶対配置をスタック親へ移譲）、`app/controller` / `app/operator`、Jest、README
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Frontend README
- **触れない**: `Backend/**`、OpenAPI、`api.generated.ts`、`weatherDriftVector*`、`weatherLayer*`、Conflict / Sep バナーの検知ロジック

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] `cd Backend && ./gradlew test`
- [x] 1440×900 `/controller`（モック location + weather + session/summary）
