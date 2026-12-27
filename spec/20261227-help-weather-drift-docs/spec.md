# /help 気象ドキュメントとドリフト付きサンプル（Frontend）— ロードマップ 6-3（spec-124 / help-weather-drift-docs）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、同梱気象サンプル [20261227-sample-weather-scenario](../20261227-sample-weather-scenario/spec.md)（spec-103）、Operator WEATHER CELLS [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）、ドリフト UI [20261227-weather-cell-drift-ui](../20261227-weather-cell-drift-ui/spec.md)（spec-117b）、5 分予報ベクター [20261227-weather-drift-radar-vector](../20261227-weather-drift-radar-vector/spec.md)（spec-119）、WX バナー [20261227-weather-alert-banner](../20261227-weather-alert-banner/spec.md)（spec-120）、レポート気象 [20261227-session-report-weather](../20261227-session-report-weather/spec.md)（spec-121）、英語ラベル [20261227-controller-operator-english-labels](../20261227-controller-operator-english-labels/spec.md)（spec-123）
- **リポジトリ配置**: `spec/20261227-help-weather-drift-docs/spec.md`
- **前提 main**: `eacc9e348b2bb03d35ae9b9a58e2f365cf6f8af5`
- **スロット**: Frontend のみ（docs + sample）。Backend / OpenAPI / `api.generated.ts` 非変更。並行レーン PR #254（`weatherCellsPanel` / `utility/weather/*`）は非接触。

## 概要

`/help` の気象セクション（ja/en）に Operator WEATHER CELLS・ドリフト表示・WX バナー・REPORT の気象 KPI を追記し、同梱 `tokyo-weather-scenario.json` の HEAVY セルにドリフトを付けてデモで確認できるようにする。

## 背景・課題

### 現状

- `/help` 気象はセル塗り・高度帯・風読出し・サンプル読込のみ。
- 同梱気象サンプルのセルはすべて静止（`driftSpeedKt` / `driftHeadingDeg` なし）。

### 課題（Problem Statement）

- Operator パネル・ドリフト矢印・`WX` / `WX?`・REPORT の気象欄がヘルプに無い。
- ドキュメントされたデモを読んでもドリフト表示が出ない。

### なぜ今か（Motivation）

spec-115 / 117b / 119 / 120 / 121 が main に揃い、docs + sample の追従が残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Help copy**: `Frontend/utility/i18n/messages.ts` に気象段落を加算（ja/en）。Operator の WEATHER CELLS（ADD CELL / REMOVE / CLEAR ALL・任意 DRIFT SPEED (KT) / DRIFT HDG (DEG)）、レーダー上の 5 分ドリフト矢印・破線予報円・`HHH/SS`、機体の `WX` / `WX?` と WX バナー（INSIDE 赤 / PREDICTED 琥珀・Horus 訓練用で標準 STARS ではない）、SESSION RECORDING の REPORT にある WEATHER ALERTS / WEATHER AIRCRAFT を簡潔に書く（言語あたり 1–3 短段落相当）。UI ラベルは英語表記のまま日本語文中でも引用する（`RADAR DISPLAY` / `WEATHER CELLS` など）。`helpSections.ts` は段落キー追加時のみ更新。
2. **D2 Sample drift**: `Frontend/public/samples/tokyo-weather-scenario.json` の HEAVY セルに `driftSpeedKt: 30` / `driftHeadingDeg: 90` を付与。他セルは静止のまま。
3. **D3 Tests**: `sampleScenarios.test.ts` で HEAVY のドリフトと他セルの非ドリフトを固定。`helpGuide.test.tsx` で新段落・英語ラベル引用を検証。Backend が同ファイルを読むテストがあれば同様に更新（現状なし）。
4. **D4 Quality**: 新規コメント禁止。eslint / Stryker disable / allow-list 禁止。`<input type="number">` 禁止。`format:check` / lint / typecheck / knip / test / build / 変更行変異 0 Survived / 0 NoCoverage。任意で `npm run help:screenshots`。
5. **D5 Docs**: 本 spec、`spec/spec.md`、`Frontend/README.md`、ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **既存 p1–p4 を全面書き換え**: 既存説明を壊さず加算する方が差分が小さい。
- **全セルにドリフト**: 静止セルの互換デモを残すため HEAVY のみ。

### トレードオフ（Trade-offs）

- **メリット**: ヘルプとサンプルが現行気象機能と一致。Frontend のみ。
- **デメリット**: `/help` 気象がやや長くなる（短段落に抑える）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型、`weatherCellsPanel` / `utility/weather/*`、レーダー描画ロジック、Home カタログ追加

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Frontend `npm test` / lint / typecheck / knip / build / format:check
- [x] `npm run test:mutation:changed`（変更行 0 Survived / 0 NoCoverage）
- [x] 本 spec / `spec/spec.md` / README
- [x] `/help`（日本語）気象セクションの 1440×900 スクリーンショット

---

## 影響範囲

- **Frontend**: `utility/i18n/messages.ts`、`utility/i18n/helpSections.ts`、`public/samples/tokyo-weather-scenario.json`、`sampleScenarios.test.ts`、`helpGuide.test.tsx`、README
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Frontend README
- **触れない**: `Backend/**`、OpenAPI、`api.generated.ts`、`weatherCellsPanel*`、`utility/weather/**`

---

## 検証

- [x] `cd Frontend && npm run format:check && npm run lint && npm run typecheck && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] 1440×900 `/help`（日本語）気象セクション
