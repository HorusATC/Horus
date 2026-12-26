# Weather refresh polling (Frontend)

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **親 spec**: [spec/spec.md 6-3](../spec.md)
- **Roadmap**: 6-3 気象レーダー / Issue [#70](https://github.com/HorusATC/Horus/issues/70)
- **親スライス**: [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)（spec-87）

## 概要

RadarCanvas の気象セル取得をマウント一回から、位置更新と同じ `LOCATION_UPDATE_INTERVAL`（1000 ms）のポーリングへ拡張する。別タブ／クライアント／API でシナリオを載せ替えたあとも、レーダーをリロードせずにセルが追従する。

## 背景・課題

### 現状

- spec-87 は `GET /api/scenario/weather` をマウント時に一度だけ読む。
- Backend（spec-86）はシナリオ load でセルを置換できる。

### 課題（Problem Statement）

- 別タブや API でシナリオを載せ替えても、既に開いているレーダーはリロードまで古いセルのまま。

### なぜ今か（Motivation）

- 気象 API と描画レイヤーが揃い、取得経路だけが静的な状態。UI／色／トグルは変えずにポーリングを足せる。

---

## 方針

### 決定方針（Decision）

**D1 Poll cadence**

- マウント時の一回取得は `startWeatherPoll` の即時初回 pull として同じループに含める（別途の並列マウント fetch は置かない）。
- 以降 `GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL`（1000 ms）で `GET /api/scenario/weather` を繰り返す。
- Backend・新 API・`backendRewrites` の変更はしない。

**D2 Failure / empty**

- ポーリング失敗（HTTP・ネットワーク・不正ボディ）は前回成功セルを保持する（`onCellsUpdated` を呼ばない）。
- 成功した空応答（`cellCount: 0` / `cells: []`）はセルをクリアする。
- 初回 pull 失敗時は ref 初期値の空配列のまま（見た目は従来のマウント失敗と同一）。

**D3 In-flight / unmount**

- 直前リクエストが飛行中の tick はスキップする。
- アンマウントで interval を消し、飛行中リクエストを abort する。abort 後に解決した成功応答は適用しない。

**D4 Display**

- 「気象セル」トグル・レイヤー順・色・描画は変えない。天気なしシナリオの見た目は現状と同一。

**D5 Tests**

- Jest + fake timers: 1 interval 後に変化反映、空応答でクリア、失敗で前回保持、重複リクエストなし、アンマウントで interval 停止、マウント取得あり。

### 検討した他案（Alternatives Considered）

- **案 A**: 位置ポーリングに相乗り。採用しない理由: 気象は独立エンドポイントで、失敗時の保持方針が位置フィードと異なる。
- **案 B**: マウント取得をやめて interval のみ。採用しない理由: 初回表示が最大 1 秒遅れる。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ差し替えがレーダーに追従する。既存描画・トグルはそのまま。
- **デメリット / 受容する制約**: 1 秒間隔の追加 GET。リアルタイム気象フィードではない。

---

## 完了条件（Success Criteria）

- [x] `utility/radar/weatherPollLoop` + RadarCanvas 配線
- [x] D5 の Jest（fake timers）
- [x] Controller 1440×900 で気象セルが見えるスクショ
- [x] Backend / OpenAPI / 生成型は非変更
- [x] README・本 spec・`spec/spec.md` 更新

---

## 影響範囲

- **Frontend utility/radar**: `weatherPollLoop.ts`（＋テスト）
- **Frontend components**: `radarCanvas.tsx`（マウント取得＋ポーリング）
- **Docs**: 本 spec、`spec/spec.md`、`Frontend/README.md`、必要なら root / Backend README

---

## 実装計画

### Phase 1

1. `weatherPollLoop`（locationPollLoop 型）
2. RadarCanvas へ配線（マウント取得維持）
3. Jest・スクショ・ドキュメント

---

## 検証

- [x] Frontend `npm test` / `npm run build`
- [x] Backend `./gradlew test`
- [x] 手動: 気象セル付きシナリオで Controller レーダー描画確認

---

## 未解決事項（Unresolved Questions）

- 高度帯フィルタ・機体への気象影響は後続スライス

---

## 関連ドキュメント

- [spec/spec.md 6-3](../spec.md)
- [20261227-weather-radar-layer](../20261227-weather-radar-layer/spec.md)（spec-87）
- [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）
- Issue [#70](https://github.com/HorusATC/Horus/issues/70)
