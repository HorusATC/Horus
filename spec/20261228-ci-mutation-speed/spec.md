# CI mutation speed（変更行変異の高速化）

## メタデータ

- **Status**: Done
- **Date**: 2026-12-28
- **前提 main**: `635785ea`（#257 マージ後）
- **API / シミュレーション**: 変えない。製品コード（`Frontend/utility/**`・`components/**`・`app/**`・Backend）の差分は空であること

## 概要

PR #257 で required ジョブ `Frontend mutation (changed lines)` が 11〜20 分かかり、1 度は 20 分 timeout した。ゲート（`utility/**` の Survived / NoCoverage で失敗）は変えず、blocking ジョブを utility 変更行だけにし、Stryker incremental と明示 concurrency で典型 PR をおおよそ 5 分・再 push はさらに短くする。

## 背景・課題

### 現状

- `.github/workflows/ci.yml` の `frontend-mutation`（`timeout-minutes: 20`）が `npm run test:mutation:changed -- --base origin/<base>` を 1 本で実行する。
- `Frontend/scripts/mutation-changed.mjs` は utility と components/app/context を**同一** Stryker 実行に載せ、後段で utility のみ fail にする。
- #257 最終成功 run では約 996 mutant / 6 ファイル、dry-run 22 s、ジョブ壁時計約 13 分。うち WeatherEditor 等の report-only 変異が半分前後の時間を占め、ゲート信号を出さない。

### 課題（Problem Statement）

- 静的ゲートなのに Frontend build より遅く、修正 1 往復が約 20 分かかる。
- report-only スコープが blocking ジョブの時間を押し上げている。
- incremental も明示 concurrency も無い。

### なぜ今か（Motivation）

#257 の往復コストが実測で判明した直後であり、ゲート意味を変えずに時間だけ削れる。

---

## 方針

### 決定方針（Decision）

PdM ロック（D1–D5）:

1. **D1 Split**: required ジョブ名 `Frontend mutation (changed lines)` は維持し、Stryker 対象を変更された `utility/**` 行のみにする（pass/fail 意味は同一）。`components|app|context` は並列ジョブ `Frontend mutation report (non-utility)` へ移す（report-only、timeout でも workflow を落とさない、summary に書く）。スクリプトに `--scope utility|other|all` を追加し、無指定のローカル既定は `all`。
2. **D2 Incremental**: blocking ジョブで Stryker incremental を有効化。incremental ファイルを `actions/cache` で PR ブランチ key + base への restore-keys。key / restore-keys に Frontend の package-lock・Jest・tsconfig・mutation スクリプト・stryker.config の `hashFiles` を含め、依存・設定変更で stale を拾わない。cache miss / 壊れた JSON（parse 不可、または `.files` 無し）は削除してフル実行。
3. **D3 Parallelism**: `concurrency` をランナーの `os.availableParallelism()` に明示。Jest は worker 内 `maxWorkers: 1`。#257 相当の utility-only がジョブ壁時計約 11 分だったため、blocking を 3 shard に分ける。変更行レンジを shard 間で分割し、境界をまたぐ変異は開始行の shard が変異全体を含むまで終端を伸ばす。required 名 `Frontend mutation (changed lines)` の集約ジョブが pass/fail を出す。
4. **D4 Gate**: utility の mutator 集合・Survived/NoCoverage → fail・「utility スコープなのにレポート無し → fail」は維持。blocking の timeout は 20 分のまま。`--self-test` で scope 選択と集約を検証。
5. **D5 Evidence / docs**: PR 本文に (a) 本 PR の CI、(b) #257 相当 diff（`16df974d..635785ea`）の before/after、(c) 再 push incremental を記載。子 spec・`spec/spec.md`・README を更新。

### 検討した他案（Alternatives Considered）

- **timeout 延長だけ**: 往復コストが残る。不採用。
- **ゲート緩和（NoCoverage 許容）**: 品質ゲートを弱める。不採用。
- **shard なし**: #257 相当 utility-only が約 11 分で ~8 分を超えたため不採用。
- **ファイル単位 shard**: #257 相当は 3 ファイルで、`scenarioWeatherDraft.ts` 単体が 330 mutant あり、1 shard に残ると ~8 分目標を外しやすい。レンジ分割を採る。

### トレードオフ（Trade-offs）

- **メリット**: blocking 時間がゲートに効く変異だけになる。再 push は incremental で短縮。
- **デメリット / 受容する制約**: non-utility の変異は required に出ない（従来どおり report-only）。cache は correctness より速度；正しさは Stryker incremental の再テスト判定に依存。

---

## 完了条件（Success Criteria）

- [x] required ジョブ名と utility ゲート意味が #257 以前と同一
- [x] `--scope` / incremental / concurrency を実装し `--self-test` が通る
- [x] report-only ジョブが並列・非必須・timeout でも workflow を落とさない
- [x] docs（子 spec・changelog・README）更新
- [x] 計測証拠を PR 本文に記載

---

## 影響範囲

- `.github/workflows/ci.yml`: mutation ジョブ分割・cache
- `Frontend/scripts/mutation-changed.mjs`: scope / incremental / concurrency / 集約
- `Frontend/.gitignore`: incremental / conf 一時ファイル
- `README.md` / `Frontend/README.md` / `spec/spec.md` / 本 spec

---

## 実装計画

1. スクリプトに `--scope`・`--incremental`・concurrency・集約ヘルパと self-test を追加
2. CI で utility blocking + other report を並列化、incremental cache
3. ドキュメントと計測

---

## 検証

- [x] `node scripts/mutation-changed.mjs --self-test`
- [x] Frontend `npm test` / `npm run build`（本 PR の CI を正とする）
- [x] Backend 製品差分なし（触れない）

---

## 未解決事項（Unresolved Questions）

なし。shard は #257 相当の実測後に入れた。

---

## 関連ドキュメント

- [20261129-review-quality-gates](../20261129-review-quality-gates/spec.md)
- `Frontend/scripts/mutation-changed.mjs`
- `.github/workflows/ci.yml`
