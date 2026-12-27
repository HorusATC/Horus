# Operator WEATHER CELLS パネルのドリフト一貫性（Frontend）— ロードマップ 6-3（spec-122 / weather-cells-drift-consistency）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、Operator パネル [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）、ドリフト API [20261227-weather-cell-drift-api](../20261227-weather-cell-drift-api/spec.md)（spec-117a）、ドリフト UI [20261227-weather-cell-drift-ui](../20261227-weather-cell-drift-ui/spec.md)（spec-117b）
- **リポジトリ配置**: `spec/20261227-weather-cells-drift-consistency/spec.md`
- **前提 main**: `dd538908cf7605dee2b9b38e6506dbfc1865537f` 以降（spec-121 合流後の `origin/main`）
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator の WEATHER CELLS パネルが ADD / REMOVE 時にキャッシュ済みセル一覧を再送していたため、ドリフト中セルの中心がアンカー位置へ巻き戻る回帰を直す。変異前に `GET /api/scenario/weather` で現在の移流位置を取り、その一覧から PUT ボディを組む。一覧は `LOCATION_UPDATE_INTERVAL`（1 s）でポールし、表示座標をドリフトに追従させる。

## 背景・課題

### 現状

- パネルはマウント時・REFRESH・変異成功時だけ一覧を更新する。
- ADD / REMOVE はローカル `cells` から PUT ボディを組む。
- Backend の `replaceAll` は提出位置を新しいドリフトアンカーにし、`elapsedSimSeconds` を 0 に戻す。
- GET は sim 時刻で移流した座標を返すため、キャッシュは古くなる。

### 課題（Problem Statement）

- ドリフト中に ADD / REMOVE すると、無関係なセルも含めて移流分が巻き戻る。
- 一覧の 4 桁座標も REFRESH まで古い。

### なぜ今か（Motivation）

spec-117a のドリフト導入前はセルが動かないためキャッシュは常に正しかった。ドリフト後の回帰であり、Frontend のみで閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API**: 既存 `fetchWeather` / `updateWeather` のみ。Backend / OpenAPI / `api.generated.ts` 非変更。Operator のみ。
2. **D2 Mutation**: ADD は下書き検証後に GET → 上限判定 → `PUT [...fresh, new]`。REMOVE は GET → 範囲外なら一覧差し替えのみ、範囲内なら `PUT` フィルタ。CLEAR ALL / REFRESH / マウントは従来どおり。`requestLockRef` が GET+PUT を覆う。
3. **D3 Live list**: マウント中は `LOCATION_UPDATE_INTERVAL` で GET。ロック中はスキップ。成功時は `cells` のみ更新（エラー・下書き非クリア）。失敗は黙殺。アンマウントで interval クリアと abort。
4. **D4 Tests / style**: コメント・lint 抑止なし。Jest fake timers でポール・GET-before-PUT・失敗・上限・範囲外・無効下書きを固定。Stryker 変更行 0 Survived / 0 NoCoverage。スクリーンショット 1440×900。
5. **D5 Docs**: 本 child spec、`spec/spec.md`、`Frontend/README.md`、ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **Backend にセル ID や部分更新**: OpenAPI レーンが必要で過剰。
- **キャッシュ時刻と GET の差分補正**: 複雑で検証コストが高い。再 GET で足りる。

### トレードオフ（Trade-offs）

- **メリット**: ドリフト巻き戻し解消。一覧がレーダーと同周期で追従。静止シナリオの PUT ボディは従来と同一。
- **デメリット**: ADD / REMOVE が 1 往復増える（GET+PUT）。

### 非目標（Non-goals）

- Backend / OpenAPI 変更、セル編集 UI、Controller へのパネル露出、help / サンプル変更（spec-123 / spec-124）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] ADD / REMOVE が移流後座標を PUT する
- [x] 一覧が 1 s ポールで追従する
- [x] 静止のみシナリオの既存振る舞いを維持
- [x] Frontend `npm test` / `lint` / `typecheck` / `knip` / `build` / `test:mutation:changed`
- [x] 1440×900 `/operator` スクリーンショット

---

## 影響範囲

- **Frontend**: `weatherCellsPanel.tsx`、`weatherCellMutation.ts`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: Backend、OpenAPI、`api.generated.ts`、Controller/Operator settings・`positionDataLostBanner`・`instructionMemo`・`utility/i18n/messages.ts`（並行 lane）

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] Backend / OpenAPI 非変更
