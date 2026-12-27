# 加重交通ミックス Backend（auto-spawn templateWeights）— ロードマップ 5-4 Backend スライス（spec-97 / #67）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、[spec/20261227-auto-spawn-api](../20261227-auto-spawn-api/spec.md)、[spec/20261227-scenario-auto-spawn-block](../20261227-scenario-auto-spawn-block/spec.md)
- **リポジトリ配置**: `spec/20261227-weighted-traffic-mix-backend/spec.md`
- **前提 main**: `4cf2f2dd1a514bf915a6f93bde8a42434f39eaf2`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Operator UI・難易度プリセット UI は触らない。

## 概要

定期自動スポーンのテンプレート選択に任意の加重ミックス（`templateWeights`）を追加する。省略時は今日と同じ seeded shuffle 周期。指定時は各テンプレートを weight 回繰り返してから同一 seeded RNG でシャッフルする。

## 背景・課題

### 現状

- `AutoSpawnScheduler` はテンプレートを均等にシャッフルした周期から順にスポーンする。

### 課題（Problem Statement）

- 到着／出発などテンプレート比率を訓練意図に合わせて偏らせられない。

### なぜ今か（Motivation）

auto-spawn API・シナリオ `autoSpawn`・難易度プリセットが揃い、Backend 加重ミックスが次のスライス。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: 任意 `templateWeights`（整数リスト）を `AutoSpawnStartRequestDto` とシナリオ `autoSpawn` に追加。`templates` と index 対応。各 weight は 1..10。
2. **D2**: 省略／null は従来どおり均等シャッフル（固定 seed で旧シーケンスをピン）。指定時は weight 回繰り返し後に同一 seeded RNG でシャッフル。
3. **D3**: 長さ不一致・範囲外は 400（既存エラー形）。`AutoSpawnStatusDto` に任意 `templateWeights`（欠如時キー省略・NON_NULL）。`@Schema` description なし。
4. **D4**: Backend テスト（旧シーケンス／加重分布／400／シナリオ load）。OpenAPI・生成型・`api:check`。Frontend UI なし。
5. **D5**: 本 spec・`spec/spec.md` 5-4（🔄・Backend done / Operator UI 残り）・変更履歴・Backend/README・ルート README。

### 検討した他案（Alternatives Considered）

- **確率サンプリング（置換あり）**: 1 周期の厳密比率が崩れやすいため不採用。
- **Frontend 同時実装**: 後続スライスに分離。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ／API だけで交通ミックスを表現でき、省略時はビット互換。
- **デメリット**: 周期長が weight 合計になり、テンプレ数が多いと周期が伸びる（上限 weight 10・templates 20）。

---

## 完了条件（Success Criteria）

- [x] 任意 `templateWeights`；省略／null は従来シーケンス
- [x] 加重周期の分布が weights と一致
- [x] 検証 400（不一致・0・11・null 要素）
- [x] status は未設定時キー省略
- [x] OpenAPI / 生成型 / README / テスト

---

## 影響範囲

- **Backend**: `AutoSpawnScheduler`、`AutoSpawnStartRequestDto`、`AutoSpawnStatusDto`、`AutoSpawnRequestSupport`、`AutoSpawnController`、`ScenarioController`、`openapi.json`、テスト、README
- **Frontend**: `types/api.generated.ts` のみ
- **spec**: 本ファイル、`spec/spec.md`
- **触れない**: Operator UI、難易度プリセット、サンプルシナリオ

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm run api:generate && npm run api:check && npm test && npm run build`
