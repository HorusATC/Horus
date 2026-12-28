# Flight Plan Setup 気象セルの地図配置（Frontend）— ロードマップ 6-3（spec-133 / fps-weather-place）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、FPS 気象オーサリング [20261227-fps-weather-authoring](../20261227-fps-weather-authoring/spec.md)（spec-126）、経路プレビュー描画 [20261228-fps-weather-preview](../20261228-fps-weather-preview/spec.md)（spec-128）
- **リポジトリ配置**: `spec/20261228-fps-weather-place/spec.md`
- **前提 main**: `d48f030b11c9d5af55d7a9c66bc38f504d0bdc71`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型非変更。並行 PR（spec-131 Operator WEATHER CHANGES）の Operator / session 面には触れない。

## 概要

Flight Plan Setup（`/flight-plan-setup`）の WEATHER エディタで保存済み気象セルを 1 つ選び、経路プレビュー地図のクリックまたは選択セル円内ドラッグで中心緯度・経度を置く。手入力と同じ `scenario.weather.cells[i]` 更新・同じ保存経路。Backend / OpenAPI / 生成型は変えない。

## 背景・課題

### 現状

- spec-126 で WEATHER オーサリング、spec-128 でプレビュー描画（表示のみ）。
- 教官はセル中心を緯度・経度の手入力で置いている。

### 課題（Problem Statement）

- プレビュー地図を見ながらセル中心を直感的に置けない。

### なぜ今か（Motivation）

オーサリングとプレビュー描画が揃っており、Frontend だけで配置 UX を閉じられる。

---

## 方針

### 決定方針（Decision）

1. **データ（D1）**: Backend / OpenAPI / `api.generated.ts` 非変更。配置は `scenario.weather.cells[i].latitude` / `longitude` のみを 4 小数へ丸めて更新（半径・強度・高度・ドリフトは不変）。Import/Export JSON 形は従来どおり。
2. **選択（D2）**: 各保存済みセル行に「PLACE ON MAP」トグル（i18n）。同時選択は 1 セル。再押下または Escape で解除。機体選択とは独立。選択セルはプレビューで太い白輪郭。
3. **ポインタ（D3）**: 選択中のみ、左クリックで中心を移動、選択円内ドラッグでライブ移動し pointer up で確定。選択中は経路ピック／初期位置ドラッグを抑止。未選択時のポインタ挙動は従来どおり。選択中は短いヒントを表示。削除・並び替え・Import・別シナリオ読込で選択解除。
4. **テスト（D4）**: Jest。`weatherCellPlacement`（canvas→geo 丸め・円内ヒット）、地図（配置・ドラッグ確定・未選択時ルートピック不変・選択時抑止）、エディタ（トグル・単一選択・Escape・削除で解除）、page（保存 weather 更新・export 座標）。
5. **Docs（D5）**: 本 spec・`spec/spec.md`（6-3 / #70）・README 一行・`/help` FPS WEATHER・1440×900 スクリーンショット。

### 検討した他案（Alternatives Considered）

- **常時ドラッグ可能**: 経路ピックと衝突しやすい。明示トグルの方が安全。
- **Backend 配置 API**: 不要。シナリオ JSON 編集と同じ経路で足りる。

### トレードオフ（Trade-offs）

- **メリット**: 手入力なしでセル中心をプレビューに合わせられる。
- **デメリット**: 選択中は経路編集が一時不可（意図的）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型変更
- Operator / session（spec-131）面
- 半径・強度などの地図編集
- 未選択時の既存ポインタ挙動の変更

---

## 完了条件（Success Criteria）

- [x] PLACE ON MAP で 1 セル選択・Escape／再押下／削除で解除
- [x] 選択中クリック／円内ドラッグで中心を 4 小数丸め更新
- [x] 選択中は経路ピック・初期位置ドラッグ抑止。未選択時は従来どおり
- [x] 選択セルの白輪郭とヒント表示
- [x] Jest（helper / RoutePreviewMap / WeatherEditor / page）と Frontend format/lint/typecheck/knip/test/build、Backend `./gradlew test`
- [x] 1440×900 スクリーンショット（tokyo-weather・1 セル選択・ヒント可視）

---

## 影響範囲

- **Frontend**: `weatherCellPlacement.ts`、`RoutePreviewMap.tsx`、`routePreviewWeatherDraw.ts`、`WeatherEditor.tsx`、`page.tsx`、i18n、`/help` 文言、テスト
- **spec / README**: 本ファイル、`spec/spec.md`、`README.md`、`Frontend/README.md`
- **触れない**: Backend、OpenAPI、`api.generated.ts`、`Frontend/app/operator/**`、`Frontend/utility/session/**`、並行 PR の Operator session 面

---

## 検証

- [x] `cd Frontend && npm run format:check && npm run lint && npm run typecheck && npm run knip && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] スクリーンショット目視
