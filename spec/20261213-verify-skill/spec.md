# Horus を、エージェントが 1 コマンドで起動・操作・証明できるようにする（整理週 G5: verify-horus スキルと機能マップ）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md` の G5、[spec/20261213-frontend-boundaries/spec.md](../20261213-frontend-boundaries/spec.md)（#173、G4）、[spec/20261213-backend-dedupe/spec.md](../20261213-backend-dedupe/spec.md)（#172、G3）、[spec/20261206-doc-prune-and-fact-lint/spec.md](../20261206-doc-prune-and-fact-lint/spec.md)（`check-doc-facts` の元）、[spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)（R1–R10）、[spec/20261121-one-command-quickstart/spec.md](../20261121-one-command-quickstart/spec.md)（`dev-up.sh`）
- **リポジトリ配置**: `spec/20261213-verify-skill/spec.md`
- **前提 main**: `f478aa332cee65cb215ea36129a8f412ee96a484`（#173 マージ後）。行番号・件数はこの commit のもの。計測は `/workspace/g5/horus`（`f478aa3` の detached HEAD から作った試作ブランチ）で行った。
- **スロット**: Backend 以外。**`Backend/**` は 1 ファイルも触らない**（PR #174 が `Backend/**` を触っているため。読むだけ）。触るのは `.cursor/skills/verify-horus/**`（新規）、`scripts/`、`AGENTS.md`、`docs/DEVELOPMENT.md`、`.cursor/rules/pr-quality-gates.mdc`、ルート `README.md`、`.gitignore`、`Frontend/` の 3 ファイル（コンポーネント 1、そのテスト 1、README 1 行）。`.github/**`、`.husky/**` は触らない（下の「CI」）。
- **API**: 変えない。画面の挙動も変えない（`data-testid` 属性を 1 つ足すだけ）。
- **試作**: `/workspace/horus-ops/spec-47-prototype.patch`（`f478aa3` に `git apply` で当たる。30 ファイル、+1,387 / −29 行）。この spec の数値はすべて、この試作を box で動かして測った。証拠（スクリーンショット、`results.json`、Backend / Frontend のログ）は `/workspace/horus-ops/spec-47-evidence/`。実装はこの patch を下書きにして、レビューの指摘を直しながら作り直してよい。
- **一次資料**: Lauren Tan（poteto）の pstack。`create-verification-skill`、`maintain-verification-skill`、`no-prose`、`principle-encode-lessons-in-structure`、`principle-prove-it-works`、`principle-build-the-lever`、`poteto-mode/playbooks/eval.md`。`https://github.com/cursor/plugins/tree/main/pstack` の `main`（2026-12-13 に raw で取得。依頼文の `poteto-mode/playbooks/eval.md` は、実際には `skills/poteto-mode/playbooks/eval.md`）。

## 概要

Horus を変えたエージェントが「動いた」と言える根拠は、いま次の 3 つに散っている。

1. レビュー担当の box にある使い捨てスクリプト（`/workspace/pw` に 46 本の `prNNN-smoke.js`、`/workspace/horus-verify-artifacts` に 18 本の `.mjs`）。リポジトリの外にあり、`localhost:3333` を直書きし（46 本中 41 本）、毎回書き直される。
2. `scripts/verify-quickstart.sh`（curl で 5 項目。ブラウザは使わない）。
3. `AGENTS.md` と `docs/DEVELOPMENT.md` の文章。CI・ESLint・テストがすでに止めている規則の言い換えを含む。

この spec は、pstack の方針（コードで書けるものは文章にしない。検証は 1 つのスキルが持つ）に従って、次を行う。

1. `.cursor/skills/verify-horus/` を作る。`node .cursor/skills/verify-horus/verify.mjs run [feature…]` が、Backend + Frontend の起動、機能ごとの操作（ブラウザ）、API での結果確認、スクリーンショットの保存、停止までを行う。**22 チェック、6 機能、箱で 56.8 秒、22/22 合格**（2026-12-13 03:18 JST の実測）。
2. 機能マップ `features/` を作る。1 機能 1 ファイル。コード・テスト・spec・drive スクリプトの場所を frontmatter に持ち、`scripts/check-doc-facts.mjs`（CI の `pr-body.yml` が実行）を拡張して、パスの誤り・見出しの崩れ・未検査の Sub-feature・未登録の画面を落とす。
3. 同じ規則を言い換えていた文章を消す。`AGENTS.md` を 2,152 → 1,063 B、常時読み込みの 2 ファイル（`AGENTS.md` + `pr-quality-gates.mdc`）を 4,080 → 3,256 B（−20%）にする。

## 背景・課題

### 現状（main `f478aa3`、コードで確認）

**1. 検証の入口が無い**

- `.cursor/` には `environment.json`（`npm ci` のみ）と `rules/pr-quality-gates.mdc` だけ。スキルは 0 件。
- `scripts/dev-up.sh` はポートを直書きする（`:191` の `for port in 8080 3333`、`:337–338` の `wait_for_url`）。ログは共有の `.dev-logs`（`:8`）。同じチェックアウトで 2 つは起動できず、別のレビュー担当と同じ 8080 / 3333 を取り合う。現にレビュー担当は 8180 / 8181 / 3337 / 3338 などへ逃げている。
- 起動の終わりは「`Horus is ready.`」と URL の 200 だけで、「Frontend 経由で Backend に届く」ことは見ていない。

**2. ブラウザで操作する手段が、リポジトリの外にしかない**

- Playwright は repo のコードと `package.json` のどこにも無い（`f478aa3` で `git grep -il playwright` が当たるのは `spec/**` の文章 6 ファイルだけ）。レビュー担当は box の `/workspace/pw`（`playwright ^1.65.1`）に 46 本を溜めている。
- レーダーの機の選択は、キャンバスをグリッド状にクリックし、`console.log("Clicked on aircraft", …)`（`Frontend/components/radarCanvas.tsx:554`）を拾って確かめる方式。ログを消すと全スクリプトが壊れる。選択を DOM で確かめる手段（`data-testid`）が無い。

**3. `verify-quickstart.sh` と CI**

- `scripts/verify-quickstart.sh` の check 1 は README の先頭 80 行の検査（CI の `frontend` ジョブが `--readme-only` で実行）。check 2〜5 は curl（ホーム 200、サンプル読込、5 機、2 秒後に位置が変わる、VAMOS で 1 機）。`ci.yml:244` の `docker` ジョブが `--live` で実行する。
- ブラウザは使わないので、ボタンが押せること、画面に値が出ることは確かめない。

**4. 機能の地図が無い**

- `spec/spec.md` の「コードベース・マップ」は `2026-05-09 時点`。91 個の spec のどれがどの画面・どのテストに対応するかを引く手段は、grep しかない。
- `check-doc-facts.mjs` の検査対象は 8 ファイル（`AGENTS.md`、`.mdc`、`docs/DEVELOPMENT.md`、PR テンプレート、README 3 本）。REF（本文のバッククォートとリンクのパスが存在する）、VERSION、FRONTMATTER の 3 種。`.github/workflows/pr-body.yml:41–42` が `node scripts/check-doc-facts.mjs` と `node --test scripts/check-doc-facts.test.mjs`（7 件）を全 PR で実行する。**新しい種類の文書を足すだけで、CI の配線は要らない。**

**5. エージェント向けの文章（分類）**

`AGENTS.md`（2,152 B）の主張を 1 つずつ、`no-prose` の分類で仕分けた。

| 主張 | 分類 | 行き先 |
|---|---|---|
| 「Java は 21 のみ（22 / 24 は使わない）」 | コードの言い換え | `Backend/build.gradle` の toolchain と、`check-doc-facts` の VERSION が止める。**削除** |
| 「コードを変えたら README を同じ変更で更新する」 | 機械で強制済み | `check_pr_body.py --diff` の「README 同伴」ゲート（`pr-quality-gates.mdc:9` も CI と明記）。**削除** |
| テスト 6 項目（反証、2 値が異なる fixture、確定経路、エラーの寿命、既存期待値を弱めない、実測だけ） | `pr-quality-gates.mdc`（`alwaysApply: true`）の R1・R2・R3・R4・R5・R7・R8・R9 と重複 | **削除**。固有の 3 点（テストは製品コードを import する、`<` と `<=` を内側・境界・外側で分ける、確定経路のヘルパ `test-utils/commit.ts`）だけ R1・R3・R4 へ移す |
| 「新機能・設計変更の前に spec を書く」 | 手順（強制は PR 時の `--diff`） | 残す。`npm run spec:new` の入口として |
| `--no-verify` は使わない | 方針（フックは迂回できる） | 残す |
| 機能を足す・変えるときは動かして確かめる | 新規 | 残す（1 行。スキルへのポインタ） |
| ドメイン定数の単一ソース、訓練用近似は公式基準ではない | 判断 | 残す |

`docs/DEVELOPMENT.md`（2,522 B）の「レビュー品質ゲート」の 2 段落のうち、変異テストの実行方法（`package.json` と `ci.yml` の言い換え）と、`formatDisplayWholeNumber` / `NumericTextInput` / `ArchitectureRulesTest` / `ReadmeApiTableTest` の説明（`Frontend/.eslintrc.json` の `no-restricted-syntax` のメッセージがすでに置き換え先を名指しする）は、チェックの言い換え。**削除**。

### 基準（`f478aa3`、box で実測）

| 項目 | 値 |
|---|---|
| Jest | 79 suites / 634 tests（`cd Frontend && npx jest`） |
| `node --test scripts/check-doc-facts.test.mjs` | 7 件 |
| `scripts/check-doc-facts.mjs` | ok（8 ファイル） |
| `AGENTS.md` + `.cursor/rules/pr-quality-gates.mdc`（常時読み込み） | 2,152 + 1,928 = 4,080 B |
| `.cursor/skills/` | 無い |

### 課題（Problem Statement）

- 「動かして確かめた」が、人ごと・PR ごとに書き直される。再実行できる成果物が無い。
- ポートの直書きのせいで、並走するレビュー担当が互いの環境を壊し得る。
- どの機能がどのコード・テスト・spec に対応するかを、機械で引けない。引けても、パスが古くなっても誰も気づかない。
- 同じ規則を、CI と常時読み込みの文章の両方が持っている。文章は直されず、古くなる（`doc-prune-and-fact-lint` で 14 件の古い事実が見つかった）。

### なぜ今か（Motivation）

整理週の G1〜G4 で、死コード・重複・境界・未使用が機械で止まるようになった。次に要るのは、「変えたあとに動くことを、誰がやっても同じ手順で示せる」こと。pstack の `create-verification-skill` はまさにそのための型で、`Backend` と `Frontend` が揃って動く Horus は、この型を当てる対象として小さく閉じている（1 コマンドで起動でき、状態は Backend のメモリ上）。

---

## 方針

### 決定方針（Decision）

pstack の `create-verification-skill` の 6 節（Launch / Doctor / Drive / Evidence / Cleanup / Helpers）を、**文章ではなくスクリプトとして**実装する。`no-prose` と `principle-encode-lessons-in-structure` に従い、スキル本文（`SKILL.md`、3,434 B）は、コマンドと、コードで書けない基準だけを持つ。

#### 1. スキル（`.cursor/skills/verify-horus/`）

| ファイル | 役割 | 行数 |
|---|---|---|
| `SKILL.md` | frontmatter（`name`、`description`）と、Launch / Doctor / Drive / Evidence / Cleanup。コマンドと証明の基準 | 43 |
| `verify.mjs` | CLI。`run`・`up`・`doctor`・`drive`・`down`。`drive` は `features/<id>.md` の Sub-features を読み、drive が assert しなかった ID を FAIL にする | 153 |
| `stack.mjs` | 起動・Doctor・停止。`scripts/dev-up.sh` を別セッションで起動し、`stack.json` に PID・ポート・HEAD・`Backend/` の差分のハッシュを記録する | 254 |
| `harness.mjs` | drive に渡す道具（`check`、`get` / `post`、`page`、`fill`、`pick`、`shot`、`startFromHome`、`radar`、`poll`） | 96 |
| `drive/<feature>.mjs` ×6 | 機能ごとの操作と assert | 341 |
| `features/*.md` ×7 | 機能マップ（README + 6 機能） | — |
| `package.json` / `package-lock.json` | `playwright-core` 1.66.0 のみ（ブラウザはダウンロードしない。node_modules 14 MB、gitignore 済み） | — |

**Launch**: `verify.mjs up`。`dev-up.sh` を起動し、`Horus is ready.` のあと、Frontend 経由の `GET /api/atis` が Backend の ATIS 一覧（配列）を返すまで待つ（「ready = 使える」。プロセスが答えるだけでは足りない）。空の状態から使える（Backend はメモリ上、サンプルは各 drive が読み込む）。起動に失敗したら、起動したものだけを止めて、元のエラーを返す。ポートが使用中なら**起動しない**（`dev-up.sh` が拒否し、他人のプロセスには触れない。測定: `python3 -m http.server 8281` を立てたまま `up` を実行 → 終了コード 1、リスナーは生きたまま）。

**Doctor**: `verify.mjs doctor`（読み取りのみ）。起動プロセスが生きている、2 ポートの待受プロセスの祖先に起動プロセスがいる（待受 PID は `lsof` → `ss` → Linux の `netstat -ltnp`。Darwin は `lsof` のみ。一部 Linux では `lsof` が Next の IPv6 LISTEN を落とすので後段へ進む）、`/docs.html` が 200、`/api/atis` が配列、HEAD が起動時と同じ、`git diff HEAD -- Backend` のハッシュが起動時と同じ（Backend は hot reload しないので、変えたら作り直す）。外部のスタック（Docker Compose など）には `--url <Frontend>` で HTTP の確認だけを行う。`dev-up.sh` の `port_in_use` は listener ツール（lsof/ss/netstat）を先に使い、どれも無いときだけ bind プローブ（`scripts/port-bind-probe.mjs`）を使う。bind は `EADDRINUSE` だけを使用中とし、`EADDRNOTAVAIL` / `EAFNOSUPPORT` は家族スキップ（IPv6 無効ホストで空ポートを塞がない）。

**Drive**: `verify.mjs drive [feature…]`。ブラウザは `playwright-core` + システムの Google Chrome（`channel: "chrome"`。`HORUS_VERIFY_CHROME` で実行ファイルを指定できる）。操作は ARIA の role と名前、`data-testid` で指す。結果は位置 API・ATIS API・コンフリクト API・速度 API を読み直して確かめる（画面の表示だけでは合格にしない）。

**Evidence**: `.verify/evidence/<時刻>/<feature>/*.png` と `.verify/evidence/<時刻>/results.json`、ログ `.verify/logs/`。`.verify/` は gitignore 済みで、`down` は消さない（測定: `run` のあと、証拠とログが残り、`stack.json` と 2 ポートが無い）。

**Cleanup**: `verify.mjs down`。起動時に記録した PID の子孫だけを止め（SIGTERM → 30 秒待って SIGKILL）、2 ポートが空くのを確かめる。`run` は `finally` で必ず実行する。

**Helpers**: すべて `node` で実行でき、`SKILL.md` に呼び出しを示す。`dev-up.sh` は `HORUS_BACKEND_PORT`（既定 8080）、`HORUS_FRONTEND_PORT`（既定 3333）、`HORUS_LOG_DIR`（既定 `.dev-logs`）を読むようにし、`SERVER_PORT` と `BACKEND_SERVER_PORT` を子に渡す。既定のままなら動作は変わらない。

#### 2. 機能マップ（6 機能）

| ID | 機能 | 画面 | チェック | 数 |
|---|---|---|---|---|
| `sample-scenarios` | サンプルシナリオの開始 | `/` | `samples-listed`、`sample-count-matches-label`、`arrival-atis-runway`、`positions-move`、`json-upload` | 5 |
| `operator-instruction` | Operator の指示入力 | `/operator` | `select-aircraft`、`panel-prefilled-from-api`、`execute-updates-instruction`、`heading-turns-toward-instruction` | 4 |
| `simulation-control` | 開始・停止・倍速 | `/operator` | `pause-freezes-positions`、`start-resumes-motion`、`time-scale-sets-speed` | 3 |
| `atis-runway` | ATIS（使用滑走路・風） | `/controller`、`/operator` | `controller-sets-runway`、`controller-sets-wind`、`operator-sees-atis`、`operator-atis-read-only` | 4 |
| `conflict-alerts` | STCA 表示 | `/controller`、`/operator` | `strip-matches-api`、`select-aircraft-in-pair`、`selected-aircraft-pairs-match-api` | 3 |
| `flight-plan-setup` | フライトプラン設定 | `/flight-plan-setup` | `plan-lists-routes`、`start-replaces-scenario`、`route-reaches-backend` | 3 |
| **合計** | | 4 画面すべて | | **22** |

各ファイルは pstack の形（H1 + 1 段落 + 4 つの H2: `Sub-features` / `How to get to it (user POV)` / `Driving it with verify.mjs` / `Gotchas`）に、次の frontmatter を足す。

```yaml
code:   # 画面・コンポーネント・API クライアント・BFF のルート・Backend の API クラス
tests:  # Jest などのテスト
spec:   # 関係する spec
drive:  # この機能を操作して確かめるスクリプト
```

pstack の「実装の詳細を機能ファイルに書かない」には従うが、依頼の「コード・テスト・spec の場所」は frontmatter に**構造化データとして**置く。本文はユーザー視点のまま（機能の説明、到達手順、実行コマンド、罠）。frontmatter は文章ではなく、機械が検査する。

「実行コマンド」の節は、`drive <id>` の 1 行と、証拠のファイル名だけ。assert の中身を本文に重ねて書かない（スクリプトが唯一の定義）。

**drive の要点（試作で実際に見つかった罠。いずれも `Gotchas` と harness に反映済み）**

- ボタン・入力は hydration の前に操作すると効かない。`networkidle` を待ち、入力は `t.fill`（値が残るまで最大 5 回やり直す）で行う。測定: これが無いと、サーバー起動直後の最初の drive で `controller-sets-wind` が不定期に落ちた（22 件中 2 件落ち）。
- Haneda サンプルには同一座標の 2 機がある。重なった機は先頭の 1 機しか選べない。`conflict-alerts` はペアのどれかが選べれば良い（`SKY202` が選ばれた）。
- 機の選択は、キャンバスを 20 px 刻みでクリックし、`data-testid="selected-callsign"` の表示を読む（約 8 秒）。`radarCanvas.tsx` の `console.log` には依存しない。

#### 3. `check-doc-facts` の拡張（新しい仕組みは作らない）

`scripts/check-doc-facts.mjs`（131 → 186 行）に 1 節 `FEATURE` を足し、`DOC_FILES` に `.cursor/skills/*/SKILL.md` と `.cursor/skills/*/features/*.md` を加える（既存の REF と VERSION が、スキル本文と機能ファイルの本文にも掛かる）。`.cursor/skills/*/features/*.md`（`README.md` を除く）ごとに:

| 規則 | 落ちる条件 | テスト（`scripts/check-doc-facts.test.mjs`） |
|---|---|---|
| FEATURE（frontmatter） | `code` / `tests` / `spec` / `drive` のどれかが空、またはパスが追跡ファイル（`dir/` なら追跡ディレクトリ）に無い | 「a feature whose code path does not exist is rejected」 |
| FEATURE（見出し） | H2 が `Sub-features` → `How to get to it (user POV)` → `Driving it with …` → `Gotchas` の順でない | 「reordered feature headings are rejected」 |
| FEATURE（検査の網羅） | Sub-features の ID が、`drive` ファイルに `"<id>"` として現れない | 「a sub-feature id that the drive script never asserts is rejected」 |
| FEATURE（索引） | `features/README.md` が、同じ階層の `.md` へのリンクを欠く | 「a feature file missing from the index is rejected」 |
| FEATURE（画面の網羅） | `Frontend/app/**/page.tsx` が、どの機能の `code` にも無い（機能ファイルが 1 つでもあるとき） | 「a Frontend page that no feature claims is rejected」 |
| REF（既存） | 本文のバッククォート・リンクのパスが無い（`SKILL.md` と機能ファイルにも適用） | 既存 |

実際、試作の途中でこのチェックが 2 件の誤りを落とした（存在しない `Frontend/utility/api/simulation.test.ts` を機能ファイルに書いた、本文に存在しない `results.json` をバッククォートで書いた）。

**画面の網羅は `Frontend/app/**/page.tsx` だけ**（4 画面。6 機能で全部覆われる）。Backend の `*Controller.java`（7 ファイル）まで要求すると、あと 3 機能（管制メモ、手続き割当、セッション記録）が要る。この PR では入れない（PdM 判断 3）。

#### 4. 文章の削除（`no-prose` の 1〜2 段階）

| ファイル | 変更前 → 後 | 内容 |
|---|---|---|
| `AGENTS.md` | 2,152 → 1,063 B | 「Java は 21 のみ」、README 同伴、テスト 6 項目、フック / CI の言い換えを削除。スキルへのポインタ 1 行を追加 |
| `.cursor/rules/pr-quality-gates.mdc` | 1,928 → 2,193 B | `AGENTS.md` にだけあった 3 点を R1・R3・R4 へ移す。R10 に `verify.mjs run` の末尾を添える一文 |
| `docs/DEVELOPMENT.md` | 2,522 → 2,322 B | 変異テストの実行方法と、ESLint / ArchitectureRulesTest が言い換える段落を削除。「動作確認」の節（5 行）を追加 |
| 常時読み込み（`AGENTS.md` + `.mdc`） | 4,080 → **3,256 B（−824、−20%）** | |

削除の根拠は、各主張を機械が止めていることの確認（上の表）。`Backend/**` にある同種の文章（`Backend/README.md` の「動作確認」17,932 B、`Backend/docs/test-data/MANUAL_TEST.md` 10,294 B、`Backend/docs/test-data/README.md` 4,458 B）は、このスキルが一部を置き換えるが、**この PR では触れない**（PR #174 と衝突するため。#174 のマージ後の別 spec。「範囲外」）。`spec/**` と `aip/*.md` は対象外。

#### 5. ブラインドの除去実験（`no-prose` の 3 段階）の事前登録（**未実施**）

この spec の作成では、エージェントを起動しない（依頼の制約）ので、段階 3 は実施していない。実施する場合の事前登録:

- **対象**: 残った文章 = 新 `AGENTS.md`（1,063 B）、`pr-quality-gates.mdc`（2,193 B）、`docs/DEVELOPMENT.md`（2,322 B）、`verify-horus/SKILL.md`（3,434 B）。
- **タスク（2 件）**: T1 = Frontend の小さな振る舞い変更（例: Operator の入力欄の表示を 1 つ変える）。採点は Jest の probe（変更の反証テストが落ちる / 戻すと落ちる）と、`drive` が通ること。T2 = ATIS の使用滑走路の変更後に、画面と API が一致することの確認。採点は `.verify/` の証拠の有無、`results.json` の全 PASS、プロセスとポートの残留 0、`Backend/**` の差分 0。
- **条件**: A = 現在の全文章とスキル。B = `AGENTS.md` + `.mdc` のみ（スキルと `docs/` 無し）。C = `AGENTS.md` のみ。各条件で、クリーンな commit から**独立した 3 回**。
- **削除ルール（事前登録）**: 大きい方の文章セットは、中央値が小さい方を 2 点（10 点満点）以上上回り、probe の退行が無いときだけ残す。満たさなければ削除する。
- **盲検**: 候補に見えるディレクトリ・ファイル・プロンプトに `eval` / `test` / `judge` / `rubric` / `score` / `benchmark` / `candidate` を含めない。プロンプトは普通の依頼文にする。判定は別ベンダーのモデルが、ラベルだけを見て行う。トランスクリプトで、開いたファイルと、他の条件・git 履歴・他の実行の読み取りを確認する。
- 出典: `poteto-mode/playbooks/eval.md`、`no-prose` 3〜4。

### 検討した他案（Alternatives Considered）

| 案 | 採らない理由 |
|---|---|
| Playwright を `Frontend/package.json` の devDependency にする（`@playwright/test` でスペックを書く） | `Frontend` の `npm ci`・knip・ESLint の対象に入り、CI の `frontend` ジョブの時間と、`Frontend/package-lock.json` が増える。Backend も起動する検証は `Frontend` の中に収まらない |
| レビュー担当の `/workspace/pw` に置いたまま、リポジトリに入れない | 再実行できない。ポート直書き 41 本。PR ごとに書き直し。リポジトリを持つ側（`.cursor/skills/`）に置かないと、エージェントが見つけられない |
| スキルを Markdown の手順書だけにする | `no-prose` に反する。手順は書いた瞬間に古くなる。実行できる成果物（`verify.mjs`）と、実行して通ったログが、唯一の定義 |
| 機能マップを生成する（`features/README.md` や `spec/spec.md` のコードベース・マップをスクリプトで作る） | 機能の説明（ユーザー視点）と drive は生成できない。生成できるのは索引（6 行）と、コード・テストの対応だけで、それは frontmatter の検査（網羅 + パスの存在）で足りる。索引は「リンクの欠落」を落とす検査で十分 |
| `check-doc-facts` と別の `check-features.mjs` を作る | 依頼は「既存を拡張する」。`pr-body.yml` への配線も要らず、`tracked` と `read` の再利用で 55 行に収まった |
| 起動を `docker compose` だけにする | この box に docker が無く、証明できない。`dev-up.sh` の 12 行の変更で、同じ起動を再利用できる。Compose は `--url` で操作できる（「検証」の未検証欄） |
| 画面の機の選択を、座標の計算（`CoordinateManager` の式の複製）で行う | 製品のロジックを複製し、ずれたら静かに外れる。グリッド走査 + `data-testid` は、ずれたら必ず FAIL する |
| CI で毎 PR に `verify.mjs run` を走らせる | 56.8 秒（温まった box）が、CI では Gradle のコールドビルドと `npm ci` で数分になる。この box で CI の挙動は証明できない。段階的に入れる（PdM 判断 4） |

### トレードオフ（Trade-offs）

- **メリット**: 1 コマンドで、起動から証拠の保存まで。22 チェックが、画面の操作と API の値の両方で合格 / 不合格を返す。パスが古くなると CI が落とす。常時読み込みの文章が 20% 減る。
- **デメリット**: スキルは 844 行のスクリプトで、保守が要る（画面の ARIA 名を変えると drive が落ちる。これは意図どおりだが、変更者が drive を直す）。Chrome と Java 21 と Node 20 以上が要る。
- **受容する制約**: 1 チェックアウトにつき 1 スタック。並走は別 worktree と別ポート。Backend を変えたら `down` → `up`。Windows は対象外（`dev-up.sh` と同じ）。機の選択に約 8 秒かかる。`scripts/verify-quickstart.sh` はこの PR では消さない（二重になる。PdM 判断 5）。

---

## 完了条件（Success Criteria）

- [x] `node .cursor/skills/verify-horus/verify.mjs run` が、空の状態から 22/22 合格で終わり、終了コード 0、終了後に 2 ポートが空き、`.verify/evidence/<時刻>/results.json` と各機能の PNG が残る（PR 本文に末尾を貼る）。試作の実測: 56.8 秒、22/22（修正後の最終の通し実行）。
- [x] 各チェックが、実際の違反で落ちる。試作の実測（下の「変異テスト表」）: STCA の件数、PAUSE の配線、Sub-feature の ID の改名、Backend の変更、使用中のポート。
- [x] `node scripts/check-doc-facts.mjs` が ok（16 ファイル）。`node --test scripts/check-doc-facts.test.mjs` が 19 件（7 → 19）。`node --test scripts/port-bind-probe.test.mjs` が 4 件。
- [x] `git diff origin/main --stat -- Backend` が空。
- [x] `git grep -il playwright -- . ':!spec' ':!*package-lock.json'` が `.cursor/skills/verify-horus/` と、それを説明する文書（README、`AGENTS.md` を除く）の中だけ。`Frontend/package.json` に Playwright が無い。
- [x] `.cursor/skills/*/features/*.md` の frontmatter の全パスが存在し、4 画面（`Frontend/app/**/page.tsx`）がどれかの `code` に載る。
- [x] `AGENTS.md` が 1,100 B 以下、常時読み込み（`AGENTS.md` + `pr-quality-gates.mdc`）が 3,300 B 以下。`AGENTS.md` に「Java は 21 のみ」と、テスト 6 項目が無い。
- [x] `scripts/dev-up.sh` が `HORUS_BACKEND_PORT`・`HORUS_FRONTEND_PORT`・`HORUS_LOG_DIR` を読み、未指定なら 8080 / 3333 / `.dev-logs`（変更前と同じ）。
- [x] 次が合格する: `cd Frontend && npm run knip && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`（試作: すべて exit 0）、`npm run test:mutation:changed -- --base origin/main`（変異体 0 件。属性の追加のみ）。
- [x] README が同じ変更で更新されている（ルート `README.md`、`Frontend/README.md`）。コードコメントは「なぜ」の 1 行だけ。新しい例外・allow-list は 0。

### テスト件数

基準 79 suites / 634 tests（Jest）、7 件（`node --test`）。

| ファイル | 内容 | 本数 |
|---|---|---|
| `Frontend/components/selectedCallsignDisplay.test.tsx`（既存） | 2 つの variant が `data-testid="selected-callsign"` でコールサインを出す | +2 |
| `scripts/check-doc-facts.test.mjs`（既存） | 完全な機能マップが通る / code・tests・spec・drive パス欠落 / 空 frontmatter / Sub-feature 未検査 / 索引欠落 / 見出し崩れ / 未登録画面 / SKILL・feature の REF | +12 |
| `scripts/port-bind-probe.test.mjs`（新規） | `EADDRINUSE` のみ使用中、IPv6 不可はスキップ | +4 |
| **合計** | Jest 634 → **636**（79 suites は同じ）、`node --test` 7 → **23**（doc-facts 19 + bind 4） | |

`verify.mjs` のチェック 22 件は、実際に起動して動かす検証（Jest の件数には入れない）。

### 既存テストの変更

assert は 1 つも変えない・消さない。既存の 4 テスト（`selectedCallsignDisplay.test.tsx`）と既存の 7 テスト（`check-doc-facts.test.mjs`）は無変更で通る。

### 変異テスト表（反証、R1）

| # | 振る舞い | 戻し方（試作で実際に行った） | 落ちるもの | 実測 |
|---|---|---|---|---|
| 1 | 機能の `code` パスの存在 | fixture の `code:` を存在しないパスにする | `check-doc-facts.test.mjs` の「a feature whose code path does not exist is rejected」 | 落ちる |
| 2 | Sub-feature が drive で assert される | fixture の drive から ID を消す | 「a sub-feature id that the drive script never asserts is rejected」 | 落ちる |
| 3 | 索引が全機能を載せる | fixture の README からリンクを消す | 「a feature file missing from the index is rejected」 | 落ちる |
| 4 | H2 の順序 | fixture の `## Gotchas` を別名にする | 「reordered feature headings are rejected」 | 落ちる |
| 5 | 全画面が機能に載る | fixture に `Frontend/app/new/page.tsx` を足す | 「a Frontend page that no feature claims is rejected」 | 落ちる |
| 6 | 選択コールサインの `data-testid` | `selectedCallsignDisplay.tsx` の属性を消す | `selectedCallsignDisplay.test.tsx` の 2 件（`findByTestId`）。drive の `select-aircraft` も落ちる | 落ちる（テスト） |
| 7 | STCA ストリップが API と一致 | `conflictSummaryStrip.tsx` の `Sep {…}` を `+ 1` にする | drive の `strip-matches-api`（`strip R/W/Sep/pairs 0,0,4,18 vs … 0,0,3,18`）、終了コード 1 | 落ちる |
| 8 | PAUSE が止める | `simulationControlButtons.tsx` の pause を start にする | drive の `pause-freezes-positions`、終了コード 1 | 落ちる |
| 9 | 宣言した ID は必ず assert される | drive の `time-scale-sets-speed` を別名にする | `verify.mjs` が `declared in features/ but never asserted`（終了コード 1）。`check-doc-facts` も `sub-feature time-scale-sets-speed is never asserted` | 両方落ちる |
| 10 | Backend の変更を検出 | `Backend/README.md` に 1 行足す（試作の作業コピーのみ。戻して差分 0 を確認） | `doctor` が `Backend changed since boot; run down then up`、終了コード 1 | 落ちる |
| 11 | 使用中のポートを奪わない | 8281 を `python3 -m http.server` で塞いで `up` | `up` が `dev-up exited early`、終了コード 1。塞いだ側は生きたまま | 落ちる / 無傷 |
| 12 | 新ファイルが追跡される前提 | patch を `git apply` しただけ（`git add` 前）で `check-doc-facts` | REF が `.cursor/skills/verify-horus/SKILL.md` ほか 4 件を落とす（追跡ファイルだけを見る） | 落ちる（意図どおり。`git add` 後は通る） |
| 13 | ハイドレーション前の入力 | `t.fill` をただの `fill` にする（過去の実行） | 起動直後の `controller-sets-wind` が不定期に落ちた（通し 1 回で 22 件中 2 件） | `t.fill` で、起動直後の単独実行 2 回と通し 2 回が合格 |

---

## 影響範囲

### 新規（20）

`.cursor/skills/verify-horus/` の `SKILL.md`、`verify.mjs`、`stack.mjs`、`harness.mjs`、`package.json`、`package-lock.json`、`drive/*.mjs` ×6、`features/README.md`、`features/*.md` ×6（19 ファイル）と、この spec（`spec/20261213-verify-skill/spec.md`）。

### 変更（11）

| ファイル | 内容 |
|---|---|
| `scripts/dev-up.sh` | ポートとログ先を環境変数で上書き可能に（既定は変更なし）。+13 / −9 |
| `scripts/check-doc-facts.mjs` | `FEATURE` 節（+55 行）、`DOC_FILES` に 2 パターン |
| `scripts/check-doc-facts.test.mjs` | +6 件 |
| `Frontend/components/selectedCallsignDisplay.tsx` | `data-testid="selected-callsign"`（2 か所） |
| `Frontend/components/selectedCallsignDisplay.test.tsx` | +2 件 |
| `AGENTS.md` | 2,152 → 1,063 B |
| `.cursor/rules/pr-quality-gates.mdc` | R1・R3・R4 に移した 3 点、R10 に一文 |
| `docs/DEVELOPMENT.md` | 2 段落を削除、「動作確認」を追加 |
| `README.md` | 「動作確認」の節と、PR 前のコマンド 1 行（+14 行） |
| `Frontend/README.md` | PR 前のコマンド 1 行 |
| `.gitignore` | `.verify/` |

合計 **31 ファイル**（新規 20、変更 11。spec を含む）。試作 patch は spec を除く 30 ファイル。

### README-TOUCH

- `README.md`: 「開発環境のセットアップ」に「動作確認」の節。「PR 作成前のチェック」に `verify.mjs run`。
- `Frontend/README.md`: 「PR 作成前のチェック」のコードブロックに 1 行。
- `Backend/README.md`: **触れない**（#174 が `Backend/**` を変更中）。`Backend/README.md` の「動作確認」とこの spec の `動作確認` は、#174 のあとで整理する（範囲外）。

### 触れないファイル（UNTOUCH）

- `Backend/**` すべて（読み取りのみ）。
- `.github/**`（CI の変更は別の PR。「範囲外」）、`.husky/**`、`.cursor/environment.json`。
- `spec/**`（この spec のフォルダを除く）、`aip/**`。
- `Frontend/` のうち上の 3 ファイル以外。
- `scripts/verify-quickstart.sh`（PdM 判断 5 の後続）。

---

## 範囲外（Out of scope）

- **CI でのスキルの実行**（`.github/workflows/`）。2 つの候補がある。(a) 夜間と手動の `verify.mjs run`、(b) `docker` ジョブの `verify-quickstart.sh --live` を `verify.mjs drive --url http://localhost:3333 sample-scenarios` に置き換え、`verify-quickstart.sh` の check 2〜5 を消す（check 1 は残す）。GitHub のホストランナーの Chrome・`npm ci`・Compose の所要時間は、この box では測れない。別の PR で、CI の実行結果を見ながら入れる。
- **Docker Compose 上の drive の実証**。box に docker が無い。`--url` モードは、`dev-up.sh` で上げたスタックに対して動作を確認した（`drive --url http://localhost:3437 simulation-control` が 3/3 合格、2026-12-13 03:23 JST）が、Compose 自体は未確認。
- **Backend の `*Controller.java` を覆う機能**（管制メモ `AtcClearanceController`、手続き割当 `ProcedureController`、セッション記録 `SessionRecordingController`）と、その網羅検査。
- **`Backend/**` の手動確認の文章**（`Backend/README.md` の「動作確認」17,932 B、`MANUAL_TEST.md` 10,294 B、`test-data/README.md` 4,458 B）の整理。#174 のマージ後の別 spec。
- **ブラインドの除去実験の実施**（上の事前登録）。エージェントの起動が要る。
- **macOS での `lsof` 経路の実証**（box には `lsof` が無く、`ss` の経路だけを実行した）。
- **`maintain-verification-skill` の定期実行**。この spec は機能マップと、パスが古くなったら CI が落とす仕組みまで。画面の挙動の変化（drive が落ちる）を、誰がいつ直すかの運用は決めていない。

## 実装計画

### Phase 1（1 PR）

1. `scripts/dev-up.sh` の 3 つの環境変数。`HORUS_BACKEND_PORT=8281 HORUS_FRONTEND_PORT=3437 ./scripts/dev-up.sh` で起動できること、未指定で 8080 / 3333（実行はポートが空いている環境で）。
2. `Frontend/components/selectedCallsignDisplay.tsx` に `data-testid` と、テスト 2 件。
3. `.cursor/skills/verify-horus/` を patch から取り込み、`npm ci`（`playwright-core`）。
4. `check-doc-facts` の `FEATURE` 節とテスト 6 件。`git add` してから `node scripts/check-doc-facts.mjs`。
5. `AGENTS.md`、`pr-quality-gates.mdc`、`docs/DEVELOPMENT.md`、`README.md`、`Frontend/README.md`、`.gitignore`。
6. `HORUS_BACKEND_PORT=8280 HORUS_FRONTEND_PORT=3437 node .cursor/skills/verify-horus/verify.mjs run` を最終 head で実行し、末尾を PR 本文に貼る（ポートは他の担当者が使っていない 8280 / 3437 を使う）。
7. 「変異テスト表」の 7・8・9・10・11 を実際に戻して、落ちることを確認し、PR 本文に貼る。
8. `git diff origin/main --stat -- Backend` が空であることを、PR 本文に貼る。

### Phase 2（別 PR、順不同）

- CI（(a) または (b)）。実行結果を見て決める。
- Backend の機能 3 つと、Backend 側の網羅検査。
- `Backend/**` の手動確認の文章の整理（#174 のあと）。
- ブラインドの除去実験。

## 検証

実行する順序と、期待する結果（試作で実測した値）:

| コマンド | 結果 |
|---|---|
| `node scripts/check-doc-facts.mjs` | ok（16 ファイル） |
| `node --test scripts/check-doc-facts.test.mjs` | 13 件合格 |
| `cd Frontend && npm run typecheck` / `lint` / `format:check` / `knip` / `tailwind:check` | すべて exit 0（lint は警告 0） |
| `cd Frontend && npm test` | 79 suites / 636 tests |
| `cd Frontend && npm run build` | exit 0 |
| `cd Frontend && npm run test:mutation:changed -- --base origin/main` | 変異体 0 件（属性の追加のみ） |
| `HORUS_BACKEND_PORT=8280 HORUS_FRONTEND_PORT=3437 node .cursor/skills/verify-horus/verify.mjs run` | 22/22、56.8 秒、終了後に 2 ポートが空く |
| `git diff origin/main --stat -- Backend` | 空 |

**ブラウザの確認**は、`verify.mjs run` そのもの（22 チェックが、実際の Chrome で画面を操作し、API で結果を確かめる）。スクリーンショットは `.verify/evidence/<時刻>/<feature>/*.png`。目視する対象: `operator-instruction/after-execute.png`（JAL505 の指示欄が 12000 / 250 / 281）、`conflict-alerts/strip.png`（ストリップの R/W/Sep/pairs が API と同じ 0,0,3,18）、`atis-runway/operator.png`（`RWY 16R`、風 160）。

**証拠**（試作、2026-12-13 03:18–03:19 JST、`/workspace/horus-ops/spec-47-evidence/`）: 通し実行の出力 `run-final.log`、`2026-12-12T18-18-35-889Z/results.json`（UTC のフォルダ名）、各機能の PNG、Backend / Frontend のログ。

**未検証（正直な欄）**:

- Docker Compose 上の `drive --url`（box に docker が無い）。
- GitHub のホストランナー上の Chrome と `npm ci`（Phase 2 で CI を入れるときに測る）。
- `lsof` がある環境（macOS）での待受プロセスの所有確認。`ss` の経路だけを実行した。
- 既定ポート（8080 / 3333）での `dev-up.sh` の起動。他のレビュー担当が使用中のため、8280 / 3437 でだけ実行した。`bash -n` は合格。コードの差は「環境変数が無ければ従来の値」の 3 行。
- Gradle のコールドキャッシュからの起動時間。試作の `up` は、依存を取得済みの box で 11.9 秒、`down` は 1.1 秒だった。

## 未解決事項（Unresolved Questions）

解決済み（PdM 2026-12-13）: D1–D11 はすべて推奨案を採用（下の「PdM 決定」）。残るのは Phase 2（CI 配線、Backend 機能 3 つと網羅、Backend 手動確認文書、ブラインド除去実験の実施）と、`spec/spec.md` の古いコードベース・マップを `features/` frontmatter から置き換えるか。

## PdM 判断（提案。各案と推奨）

| # | 判断 | 案 | 推奨と理由 |
|---|---|---|---|
| 1 | 機能マップの作り方 | (a) 手書きの機能ファイル + 機械が検査する frontmatter（試作）。(b) 索引だけ生成（`features/README.md` と `spec/spec.md` のコードベース・マップをスクリプトで作る）。(c) 全部生成 | **(a)**。ユーザー視点の説明と drive は生成できない。索引は 6 行で、欠落は検査が落とす。生成するのは、frontmatter から作る「コードベース・マップ」（`spec/spec.md` の古い表の置き換え）を後で足すときに検討する |
| 2 | 選択コールサインの `data-testid`（Frontend 製品コード 2 行 + テスト 2 件） | (a) 足す（試作）。(b) 足さず、`radarCanvas.tsx` の `console.log` を拾う方式（現状のレビュー担当と同じ）。(c) `CoordinateManager` の式を drive に複製して座標を計算 | **(a)**。(b) はログを消すと全 drive が静かに壊れる。(c) は製品ロジックの複製 |
| 3 | 網羅検査の範囲 | (a) `Frontend/app/**/page.tsx` のみ（試作。4 画面）。(b) Backend の `*Controller.java`（7 ファイル）も（あと 3 機能）。(c) 検査なし | **(a) を今、(b) を次の PR**。(b) は 3 機能 + drive が要り、PR が倍になる。新しい画面は今すぐ止まる |
| 4 | CI への入れ方 | (a) 入れない（この PR）。(b) 夜間 + 手動のジョブ。(c) `docker` ジョブの `verify-quickstart.sh --live` を `drive --url` に置き換え。(d) 毎 PR で `run` | **この PR は (a)、次の PR で (b)→(c)**。CI の挙動はこの box で証明できない。(d) は数分の増加。(c) は `verify-quickstart.sh` の二重を解消する |
| 5 | `scripts/verify-quickstart.sh` | (a) この PR では残す（試作）。(b) check 2〜5 を消し、check 1 は `check-doc-facts` に移す。(c) 全部残す | **(a) を今、(b) を CI の (c) と同時に**。check 2〜5 は `sample-scenarios` の 4 チェックが上回る（ホームの表示、5 機、位置の移動、VAMOS 1 機）が、CI で動くまで消さない |
| 6 | Playwright の置き場所 | (a) スキル内の `playwright-core` だけ（試作。14 MB、gitignore 済み）。(b) `Frontend` の devDependency。(c) リポジトリに入れない | **(a)**。Frontend の `npm ci`・knip・CI を重くしない。ブラウザは入れず、システムの Chrome を使う |
| 7 | ブラインドの除去実験 | (a) 事前登録のみ（この spec）。(b) 実施して、削除ルールで `AGENTS.md` の残り 3 項目と `docs/DEVELOPMENT.md` を選別 | **(b) を別途**。エージェントの起動が要る。実施の指示を出せば、この spec の事前登録どおりに行う |
| 8 | R10 に `verify.mjs run` の末尾を求める | (a) 画面や API を変えた PR で求める（試作。判断ゲートの 1 文）。(b) 求めない。(c) `check_pr_body.py` で機械検査 | **(a)**。(c) は PR 本文の形を固定しすぎる。まず運用して、足りなければ (c) |

## 関連ドキュメント

- 整理週計画（G5）
- [20261213-frontend-boundaries](../20261213-frontend-boundaries/spec.md)
- [20261213-backend-dedupe](../20261213-backend-dedupe/spec.md)
- [20261206-doc-prune-and-fact-lint](../20261206-doc-prune-and-fact-lint/spec.md)
- [20261129-review-quality-gates](../20261129-review-quality-gates/spec.md)
- [20261121-one-command-quickstart](../20261121-one-command-quickstart/spec.md)
- [Frontend README](../../Frontend/README.md)
- pstack: <https://github.com/cursor/plugins/tree/main/pstack>（`skills/create-verification-skill`、`skills/maintain-verification-skill`、`skills/no-prose`、`skills/principle-encode-lessons-in-structure`、`skills/principle-prove-it-works`、`skills/principle-build-the-lever`、`skills/poteto-mode/playbooks/eval.md`）

## PdM 決定（2026-12-13 03:25 JST）
すべて推奨案を採用する。D1=a（手書き + 機械検査する frontmatter）、D2=a（選択コールサインの data-testid を追加し、テスト 2 件）、D3=a（この PR は page.tsx のみ。Controller の網羅は次の PR）、D4=a（この PR では CI に入れない。夜間・手動 → docker ジョブの置き換えは後続）、D5=verify-quickstart.sh は残す、D6=a（スキル内の playwright-core + システムの Chrome）、D7=a（除去実験は事前登録のみ）、D8=R10 に一文を追加、D9=Backend の手動確認文書の整理は #174 マージ後に別 spec、D10=日本語（H2 は英語）、D11=1 チェックアウトにつき 1 スタック。
制約: `Backend/**` と `.github/**` は変更禁止（並走中の #174 と衝突させない）。コメントは一行の「なぜ」のみ。lint の例外や許可リストは追加しない。
