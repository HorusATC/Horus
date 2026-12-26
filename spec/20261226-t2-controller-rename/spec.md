# API クラス名統一（T-2 / `*Service` → `*Controller`）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-26
- **親 spec**: [spec/spec.md T-2](../spec.md)
- **Roadmap**: T-2 / Issue [#75](https://github.com/HorusATC/Horus/issues/75)
- **spec-id**: spec-88

## 概要

`interfaces/api` に残っていた Spring `@RestController` 5 クラスのファイル／クラス名を `*Service` から `*Controller` に揃え、既存の `*Controller` と命名を統一する。HTTP パス・リクエスト／応答・ステータスは変えない。

## 背景・課題

### 現状

- 同パッケージに `FlightPlanController` / `ScenarioController` などと、`LocationService` など `*Service` 名のコントローラが混在していた。
- application 層にも正当な `*Service`（`AtisService`、`ConflictAlertService`、`RouteSuggestionService`）があり、API 層の誤名と紛らわしい。

### 課題（Problem Statement）

- 層の役割がクラス名から読み取りにくい。
- OpenAPI の springdoc タグも `*-service` になり、他コントローラの `*-controller` と揃っていない。

### なぜ今か（Motivation）

- ロードマップ T-2。挙動変更なしのリネームのみで完了でき、並行中の天気レーン（spec-86/87）とも衝突面が `openapi.json` / `spec.md` に限定される。

---

## 方針

### 決定方針（Decision）

**D1 範囲**

- リネーム対象は `interfaces/api` の次の 5 のみ（パッケージ移動なし）:
  - `LocationService` → `LocationController`
  - `CreateAircraftService` → `CreateAircraftController`
  - `ControlAircraftService` → `ControlAircraftController`
  - `SimulationService` → `SimulationController`
  - `AtsRouteService` → `AtsRouteController`
- application 層の `*Service` は触らない。
- `@RequestMapping` パスは変えない。Issue 文面の「BFF パス」部分は URL 凍結のため本 PR の対象外。

**D2 テスト**

- テストクラスのリネームは不要。
- `ArchitectureRulesTest.VALID_ALLOW_LIST` の凍結エントリを `CreateAircraftController.java#...` へ改名（追加しない）。
- `getLogger(X.class)` はクラスリネームに追随。

**D3 OpenAPI**

- springdoc タグが `*-service` → `*-controller` になることを受け入れる（`@Tag` で旧名をピン留めしない）。
- `UPDATE_OPENAPI=1` で `Backend/openapi.json` を再生成。diff はタグ行のみ。paths / schemas / operationId（特に `start_1`）は不変。
- `Frontend/types/api.generated.ts` は不変（`npm run api:check`）。

**D4 ドキュメント**

- 現行参照を更新: `Backend/README.md`、`spec/spec.md` 索引、`.cursor/skills/verify-horus/features/operator-instruction.md` / `simulation-control.md`。
- 歴史的子 spec（`spec/2026*`）は触らない。
- ルート / Frontend README はクラス名を書いていなければ触らない。

**D5 完了マーク**

- `spec/spec.md` の T-2 を ✅。BFF パス除外を短注記。

### 検討した他案（Alternatives Considered）

- **案 A**: BFF パスも同時にリネーム。採用しなかった理由: URL は凍結されており破壊的変更になる。
- **案 B**: `@Tag` で旧 `*-service` を維持。採用しなかった理由: 命名負債を OpenAPI に残すだけなので、タグ追従を受け入れる。

### トレードオフ（Trade-offs）

- **メリット**: API 層の命名が一貫し、application の `*Service` と区別しやすい。
- **デメリット / 受容する制約**: OpenAPI タグ文字列が変わる。クライアント生成型・HTTP 契約は不変。

---

## 完了条件（Success Criteria）

- [x] 5 クラスが `*Controller` にリネームされ、パス／DTO／ステータスは不変
- [x] `VALID_ALLOW_LIST` エントリが新ファイル名へ改名（件数不変）
- [x] `openapi.json` の diff はタグのみ。`operationId` `start_1` 不変。`npm run api:check` 合格
- [x] 現行ドキュメントと T-2 ✅、本子 spec Done
- [x] `./gradlew test`、Frontend `npm run build` / `npm test` 合格

---

## 影響範囲

- **Backend**: `interfaces/api` の 5 ファイル、`ArchitectureRulesTest`、`openapi.json`、`Backend/README.md`
- **Docs / skills**: `spec/spec.md`、本フォルダ、verify-horus feature 2 本
- **非対象**: application `*Service`、Frontend 生成型、BFF / rewrite パス、歴史的子 spec

---

## 実装計画

### Phase 1

1. `git mv` で 5 ファイルをリネームし、クラス名・コンストラクタ・`getLogger` を更新
2. `VALID_ALLOW_LIST` を新パスへ改名
3. `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
4. ドキュメントと `spec/spec.md` T-2 を更新
5. Backend / Frontend テストと `api:check`

---

## 検証

- [x] Backend `./gradlew test`
- [x] Frontend `npm run build` / `npm test`
- [x] `npm run api:check`
- [x] `openapi.json` がタグ以外不変であることを diff で確認

---

## 未解決事項（Unresolved Questions）

なし（BFF パスは意図的にスコープ外）。

---

## 関連ドキュメント

- [spec/spec.md T-2](../spec.md)
- [Issue #75](https://github.com/HorusATC/Horus/issues/75)
