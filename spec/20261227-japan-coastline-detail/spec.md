# japan coastline detail

## メタデータ

- **Status**: Done
- **Date**: 2026-12-27
- **Spec-ID**: spec-112

## 概要

Flight Plan Setup の経路プレビュー等で使う日本海岸線 `japanOutline` を、粗い 3 リング／65 点から Natural Earth 1:10m land 由来の均一詳細アウトラインへ差し替える。API 形・フィールド名は不変。データ値のみ更新。

## 背景・課題

### 現状

- `Backend/src/main/resources/fix/japan-outline.json` は 3 rings / 65 points。
- `GET /api/ats/route/all` の `japanOutline` として配信され、Frontend `RoutePreviewMap` が描画する。

### 課題（Problem Statement）

- 海岸線が認識しづらく、Flight Plan Setup の地理コンテキストとして粗すぎる。

### なぜ今か（Motivation）

- 経路プレビューの可読性を上げる。地図データの差し替えのみで API 契約を壊さない。

---

## 方針

### 決定方針（Decision）

PdM ロック（D1–D5）:

| ID | 決定 |
|----|------|
| D1 | Natural Earth 1:10m land（public domain）。日本域 lon 122–154E / lat 20–46N にクリップ。本州・北海道・四国・九州・沖縄／南西諸島・伊豆／小笠原など面積閾値以上を保持。韓国・中国・ロシア本土を除外。根室海峡以北の千島・樺太は除外で統一。 |
| D2 | 全域同一の Douglas-Peucker 相当（Shapely `simplify`）tolerance。目標 3,000–10,000 点・JSON ≲ 300 KB。 |
| D3 | JSON 形 `[[lat, lon], ...][]` と応答フィールド `japanOutline` を維持。OpenAPI/DTO 非変更。座標は小数 3 桁。 |
| D4 | 再現用スクリプト `Backend/scripts/generate_japan_outline.py`（アプリ実行時依存にしない）。生 Natural Earth はコミットしない。 |
| D5 | `RoutePreviewMap` の色・線はそのまま。描画は既存の `useEffect` 再描画のみ（フレーム毎の再計算なし）。Backend で読込・形状・範囲・点数のテストを追加。 |

### 生成パラメータ（再現）

- source: `https://naciscdn.org/naturalearth/10m/physical/ne_10m_land.zip`（Natural Earth、public domain）
- tolerance_deg: `0.007`
- min_area_deg2: `0.0008`
- decimals: `3`
- 結果（本 PR 時点）: **115 rings / 3153 points / ~53 KB**

### 検討した他案（Alternatives Considered）

- **案 A**: admin_0 countries の JPN のみ抽出。採用しなかった理由: D1 が land を指定。
- **案 B**: 地域別に異なる tolerance。採用しなかった理由: D2 で均一詳細が明示。

### トレードオフ（Trade-offs）

- **メリット**: 認識しやすい海岸線、再現可能な生成手順、API 非破壊。
- **デメリット / 受容する制約**: 点数増による描画コスト（中程度で受容）。千島・樺太は意図的に含めない。

---

## 完了条件（Success Criteria）

- [x] `japan-outline.json` が 3,000–10,000 点・≲300 KB
- [x] 生成スクリプトと README 再生手順
- [x] Backend テストが形状・範囲・点数を検証
- [x] OpenAPI/DTO 非変更
- [x] Flight Plan Setup スクリーンショット（Sample with routes + JAL101）

---

## 影響範囲

- **Backend**: `fix/japan-outline.json`、生成スクリプト、`JapanOutlineDataTest`
- **Frontend**: 描画データ量のみ（コード変更なし）
- **Docs**: 子 spec、`spec/spec.md`、README 群

---

## 実装計画

### Phase 1

1. 生成スクリプト追加・outline 差し替え
2. Backend テスト
3. README / spec 更新
4. 手動スクリーンショット

---

## 検証

- [x] `./gradlew test`（少なくとも `JapanOutlineDataTest`）
- [x] Frontend `npm test` / `npm run build`
- [x] Flight Plan Setup 1440x900 スクリーンショット

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 でロック済み）。

---

## 関連ドキュメント

- [Backend/README.md](../../Backend/README.md)（日本海岸線の再生成）
- [Frontend/README.md](../../Frontend/README.md)（`japanOutline`）
- Natural Earth: https://www.naturalearthdata.com/ （public domain）
