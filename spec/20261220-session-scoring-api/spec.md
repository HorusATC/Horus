# セッション採点 API（`GET /api/session/report` に `scoring` を加算）— ロードマップ 5-3 v2 Backend（spec-59）

## メタデータ

- **Status**: Accepted
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-3（[#66](https://github.com/HorusATC/Horus/issues/66)）、[spec/20261220-session-report-api/spec.md](../20261220-session-report-api/spec.md)（#180、5-3 v1 事実集計）、[spec/20261220-session-report-ui/spec.md](../20261220-session-report-ui/spec.md)（#181、v1 UI。採点 UI は後続 spec-60）
- **リポジトリ配置**: `spec/20261220-session-scoring-api/spec.md`
- **前提 main**: `834a3c0c08d54f8f6ec05e245695ece73b14429c`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` を生成更新。加算必須 `scoring` に合わせ `parseSessionReport` と既存フィクスチャのみ最小更新（採点 UI 表示は spec-60）。`Frontend/README.md`・`.github/**`・`scripts/**`・`aip/**`・`docker-compose.yml` は触らない。`SessionRecorder` / `SessionReportSnapshot` / `AircraftLocationDto` / `LocationService` / `AircraftBase` は触らない。
- **API**: 加算のみ。既存の `GET /api/session/report` に必須トップレベル `scoring` を 1 つ足す。既存フィールド・型・エンドポイントは不変。

## 概要

5-3 v1 は操作・STCA/MSAW の件数と継続秒だけを返す。v2 Backend は同じエピソード境界から **整数採点**（`rulesVersion: "v1"`）を計算し、`SessionReportDto.scoring` として同梱する。Frontend 採点 UI（spec-60）は範囲外。

## 背景・課題

### 現状（main `834a3c0`）

- `GET /api/session/report` は事実集計のみ（採点の重み・スコアなし）。
- STCA/MSAW は変化イベントからエピソードを再構成し、レベル遷移ではエピソードを切らない。

### 課題（Problem Statement）

- 採点 UI の前提となるスコア・等級・減点内訳が API に無い。
- エピソード peak 重症度（WHITE vs RED、MSA vs LOW）ごとの件数を返す契約が無い。

### なぜ今か（Motivation）

v1 集計と Operator REPORT 節が main に入った。採点は Backend だけで完結し、既存記録型を変えずに加算できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5 すべて確定

1. **D1 Additive `scoring`**: `SessionReportDto` に必須オブジェクト `scoring` を 1 つ追加。既存フィールドは不変。`deductions` は常に 5 行・固定順（WHITE / RED / SEPARATION / MSA / LOW）。整数 `long` のみ。
2. **D2 Per-episode peak**: 同一エピソード境界で peak 重症度を帰属。WHITE→RED は RED のみ。別エピソードなら WHITE+RED。MSAW も同様（MSA→LOW は LOW のみ）。間隔違反は `count=0`・`seconds=stca.separationViolationSeconds`。操作・効率は採点外。
3. **D3 Edge**: 未セッションは 100/A/全ゼロ。`truncated==true` でも下界から採点し `scoring.truncated=true`。GET は read-only。
4. **D4 Tests**: `SessionScoringCalculatorTest` 新設。`SessionReportCalculatorTest` / `SessionRecordingControllerTest` / OpenAPI スナップショットを更新。
5. **D5 Hygiene**: `@Schema(REQUIRED)`、`openapi.json` / `api.generated.ts` 加算のみ、README・spec 更新。

### 応答スキーマ（加算部）

```
scoring: {
  rulesVersion, baseScore, score, grade, totalDeduction, truncated,
  deductions: [{ category, count, seconds, pointsPerOccurrence, pointsPerSecond, points }]  // 常に 5 行
}
```

### 式（不変条件）

- `points == count * pointsPerOccurrence + seconds * pointsPerSecond`
- `totalDeduction == sum(points)`（非負・上限なし）
- `score == max(0, 100 - totalDeduction)`
- `grade`: ≥90 A / ≥80 B / ≥70 C / ≥60 D / else F
- `scoring.truncated` はトップレベル `truncated` と一致

### 検討した他案（Alternatives Considered）

- **別エンドポイント**: クライアント二重 GET。不採用（D1 加算）。
- **秒ベースのみ / 発生回数のみ**: PdM はカテゴリ混合（発生＋間隔違反秒）。不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存集計を壊さず採点 UI の入力が 1 GET で揃う。
- **デメリット**: 破棄先頭は下界のみ（`truncated` で示す）。重み変更は `rulesVersion` で将来切替。

---

## 完了条件（Success Criteria）

- [x] `GET /api/session/report` の JSON に `scoring` が必須で付き、既存フィールド不変
- [x] エピソード peak 帰属と式の不変条件をテストで固定
- [x] 未セッション 100/A、`truncated` 伝播、連続 GET で `eventCount` 不変
- [x] `openapi.json` / `api.generated.ts` 加算のみ
- [x] README・`spec/spec.md` 5-3 を更新

---

## 影響範囲

- **Backend**: `SessionScoringCalculator`、`SessionReport` / `SessionReportCalculator` / `SessionReportDto`、テスト、`openapi.json`、`Backend/README.md`
- **Frontend**: `types/api.generated.ts`（生成）、`utility/session/sessionRecording.ts` の `scoring` パース、関連テストフィクスチャ（UI 表示なし）
- **Docs**: ルート `README.md`、`spec/spec.md`、本 spec
- **触らない**: `SessionRecorder`、`SessionReportSnapshot`、`AircraftLocationDto`、`LocationService`、`AircraftBase`、Frontend README / 採点 UI、`.github`、`scripts`、`aip`、`docker-compose.yml`

---

## 実装計画

### Phase 1（本 PR）

1. 本 spec を Accepted でコミット
2. peak 帰属 + `SessionScoringCalculator` + DTO `scoring`
3. テスト・OpenAPI・生成型・README / `spec/spec.md`

### 後続

- Frontend 採点 UI（spec-60）
