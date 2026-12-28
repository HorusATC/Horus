# Home 気象サンプルボタンと /help 気象追記（Frontend）— ロードマップ 6-3（spec-129 / home-weather-sample）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、同梱気象サンプル [20261227-sample-weather-scenario](../20261227-sample-weather-scenario/spec.md)（spec-103）、/help 気象 [20261227-help-weather-drift-docs](../20261227-help-weather-drift-docs/spec.md)（spec-124）、セル EDIT [20261227-weather-cell-edit](../20261227-weather-cell-edit/spec.md)（spec-125）、FPS WEATHER [20261227-fps-weather-authoring](../20261227-fps-weather-authoring/spec.md)（spec-126）、ライブ風 [20261228-live-wind-profile](../20261228-live-wind-profile/spec.md)（spec-127）
- **リポジトリ配置**: `spec/20261228-home-weather-sample/spec.md`
- **前提 main**: `d08ebb50fbd10f5aad76f10b48d742b03c9ef29f`
- **スロット**: Frontend のみ。API / OpenAPI / Backend / 生成型非変更。`tokyo-weather-scenario.json` はバイト不変。

## 概要

Home カタログに `tokyo-weather` を 6 本目（secondary）として追加し、既存の `handleStartSample` で起動できるようにする。`/help` 気象はデモ開始経路・EDIT・FPS WEATHER・Operator WIND PROFILE を ja/en で追記する。

## 背景・課題

### 現状

- `tokyo-weather-scenario.json` は同梱済みだが `BUNDLED_JSON_NOT_IN_CATALOG` で Home ボタンなし。
- `/help` 気象は「トップにボタンなし・JSON 読込のみ」と書いてあり、EDIT / FPS WEATHER / WIND PROFILE APPLY が未記載。

### 課題（Problem Statement）

- 気象デモを 1 クリックで始められない。
- ヘルプが現行 UI（EDIT・FPS・ライブ風）に追いついていない。

### なぜ今か（Motivation）

spec-103 のサンプルと spec-125/126/127 の UI が main に揃い、カタログ公開と docs 追従が残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `SAMPLE_SCENARIO_IDS` 末尾に `tokyo-weather`。source は `public/samples/tokyo-weather-scenario.json`（バイト不変）。`BUNDLED_JSON_NOT_IN_CATALOG` から外す。起動は既存 `handleStartSample`。
2. **D2**: `sample.tokyo-weather.label` / `.summary`（ja/en）。label「START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象)」、summary「{count} 機 · weather cells + wind profile」/「{count} aircraft · weather cells + wind profile」（機数はファイル実値 3）。既存 5 ボタンの順・様式は不変（index 0 のみ primary）。
3. **D3**: `help.weather.p4`（トップから開始可）、`p5`（EDIT 追記）、`p7`（FPS WEATHER + Operator WIND PROFILE APPLY。PR #259 未マージのため経路プレビュー地図の文は省略）、`help.start.li3`（気象をファイル専用に見せない）、`helpSections.ts` に `p7`。
4. **D4**: `homePage.test.tsx`（六本・順）、`sampleScenarios.test.ts`（カタログ所属）、help は `translate` で新文言。Frontend ゲート一式。Stryker はローカルで回さず CI に任せる。スクリーンショット `spec129-home-weather-sample.png`（1440×900）。
5. **D5**: 本 child spec、`spec/spec.md`、`Frontend/README.md`、ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **別起動 API**: 既存 sample 経路で足りるため不採用。
- **primary 化**: 既定到着デモを変えないため secondary 固定。

### トレードオフ（Trade-offs）

- **メリット**: 気象デモが Home から直接。ヘルプが現行 UI と一致。
- **デメリット**: Home ボタンが 1 本増える（既存 5 本は順・様式維持）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型、サンプル JSON 内容変更、PR #259 の地図プレビュー文言（未マージ時）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Frontend `npm test` / lint / typecheck / knip / format:check / build
- [x] Backend `./gradlew test`（回帰・非変更）
- [x] スクリーンショット artifacts

---

## 影響範囲

- **Frontend**: `sampleScenarios.ts` / tests、`messages.ts`、`helpSections.ts`、`homePage.test.tsx`、`helpGuide.test.tsx`、README
- **spec**: 本ファイル、`spec/spec.md`
- **触れない**: `Backend/**`、OpenAPI、生成型、`tokyo-weather-scenario.json` バイト、既存 5 サンプル順・様式

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run format:check && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] トップ 1440×900 で 6 サンプルボタンを確認（`spec129-home-weather-sample.png`）
