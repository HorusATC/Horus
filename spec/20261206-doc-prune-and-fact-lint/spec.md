# エージェント向けドキュメントの整理と、事実の lint（check-doc-facts・PR 本文の差分ゲート）

## メタデータ

- **Status**: In Progress（#166 マージ後: 付録 B・E 削除済み。常時注入は付録 A+C = 4,420 B）
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261129-review-quality-gates](../20261129-review-quality-gates/spec.md)、[spec/20261206-code-rule-checks](../20261206-code-rule-checks/spec.md)（姉妹 spec。構造・入力・STCA スクロール・WAKE のコード検査。**この spec は、その後にマージする**）
- **リポジトリ配置**: `spec/20261206-doc-prune-and-fact-lint/spec.md`
- **前提 main**: `b49997b`（#164 マージ後）。姉妹 spec `20261206-code-rule-checks` が先にマージされている場合は、その後の main にリベースして「付録 B・E」を使わない。
- **API / 製品の挙動**: 変えない。製品コード（`Backend/src/**`、`Frontend/app|components|utility|context`）の差分は空。
- **範囲**: 散文（AGENTS.md、`.cursor/rules/*.mdc`、`docs/DEVELOPMENT.md`、README の事実、PR テンプレートのヒント）の整理と、それを守るスクリプトと CI。**Backend / Frontend のコードとテスト、`.eslintrc.json` は編集しない**（姉妹 spec が持つ）。

## 概要

エージェントが毎回読み込む文書（AGENTS.md、`project_wide.mdc`、`pr-quality-gates.mdc`）は 16,216 B あり、その大半は、CI・ESLint・型・Spotless がすでに止めている規則の言い換え、陳腐化した事実、重複である。これを 4,420 B（-73%）にまで減らし、残った事実（バージョン、パス、ルールの読み込み条件）は `scripts/check-doc-facts.mjs` で CI が検査し、PR 本文の判断ゲートのうち機械で見られるもの（触れないファイル、既存テストの弱体化、spec と README の同伴）は `check_pr_body.py --diff` が検査する。1 PR。

## 背景・課題

### 現状（main `b49997b`）

- 常時注入されるのは `AGENTS.md`（root）、`.cursor/rules/project_wide.mdc`（`alwaysApply`）、`.cursor/rules/pr-quality-gates.mdc`（`alwaysApply`）で、合計 16,216 B。`Backend/.cursor/rules/backend.mdc`（8,431 B）は Backend のファイルを開くたびに付く。
- `Frontend/.cursor/rules/frontend.mdc`（3,851 B）は `alwaysApply: false`、`globs` も `description` もなく、**手動で `@` 指定しないと読まれない（実質死んでいる）**。
- 矛盾と陳腐化: `backend.mdc` が Java 22 と Spring Boot 3 系を述べる（実際は toolchain 21、Boot 4.1.3、AGENTS.md は 22 / 24 を使わないと書く）。Next.js 14.2.15（実際は 14.2.35）が AGENTS.md、frontend.mdc、README 3 か所にある。`project_wide.mdc:27` の `../docs/DEVELOPMENT.md` はルール内の相対パスとして解決しない。`backend.mdc` が存在しない `spec/flight-plan/spec.md`・`spec/backend-redesign/spec.md` と `Horus/.cursor/rules/project_wide.mdc` を指す。Backend README が存在しない spec パスを指す。未修正の main に `check-doc-facts.mjs` を当てると 14 件（FRONTMATTER 1、REF 6、VERSION 7）。
- 規則の 192 件の分類（監査 `doc-audit/claims.csv`）で、RESTATES（CI・設定の言い換え）78、STALE/WRONG（事実が違う）21、ENFORCEABLE（検査にできる）29、JUDGMENT（判断）64。
- PR 本文のゲート（`pr-body.yml` + `check_pr_body.py`）は、5 つの見出しが埋まっているかしか見ない。「触れないファイル」に書いたパスが diff にあっても、既存テストの期待値を弱めても、spec や README がなくても通る。

### 課題（Problem Statement）

- 常時注入が大きく、エージェントのコンテキストを圧迫し、重要な数行（R 番号の判断ゲート）が埋もれる。
- 古い事実と矛盾が、エージェントの誤った実装（Java 22 前提、Spring Boot 3 前提）につながる。
- 死んだルール（frontend.mdc）と壊れたリンクを、誰も検出しない。
- 判断ゲートのうち、機械で見られるものが人頼みのまま。

### なぜ今か（Motivation）

#162・#164 で、レビュー指摘の多くが「規則はあるが検査がない」ものだった。整理（削除）と強制（検査）は対にして初めて安全になる。姉妹 spec が構造・入力の検査を入れるので、同じタイミングで、それらの散文を消せる。

---

## 方針

### 決定方針（Decision）

#### 1. 整理（散文）

| 対象 | 方針 | 前 → 後（B） |
|---|---|---|
| `AGENTS.md` | 付録 A の全文で置き換える。バージョンやコマンドは書かず、正のファイルを指す。Java 21 のみ（22 / 24 は使わない）。進め方、テスト（レビューで繰り返し落ちた点）、注意 | 8,981 → 2,212 |
| `.cursor/rules/pr-quality-gates.mdc` | 付録 C の全文で置き換える。`alwaysApply: true`。判断ゲート R1–R5、R7–R10 と変異体の仕分け 1 行。R6 は「触れないファイル」の diff ゲートで機械化されるため削除 | 3,519 → 2,208 |
| `Backend/.cursor/rules/backend.mdc` | 付録 D の全文で置き換える。`globs`（java / yml / yaml / properties / build.gradle）つき。ドメイン例外、`shared/utility`、`CommercialAircraft` の可変性の 3 項目 | 8,431 → 606 |
| `.cursor/rules/project_wide.mdc` | 削除（内容は AGENTS.md と pr-quality-gates に統合済み） | 3,716 → 0 |
| `Frontend/.cursor/rules/frontend.mdc` | 削除（死んでいた。残すべきものは AGENTS.md の「テスト」節に統合済み。ESLint が止めるものは削る） | 3,851 → 0 |
| `docs/DEVELOPMENT.md` | 付録 F の全文で置き換える（spec の書式の正。`npm run spec:new` は残す） | 3,842 → 2,262 |
| README（root / Backend / Frontend） | **残す**。陳腐化した事実だけ直す（付録 K）: Next.js 14.2.15 → 14.2.35（3 か所）、壊れた spec リンク 1 か所 | 4 行 |
| `.github/PULL_REQUEST_TEMPLATE.md` | コメントのヒント 2 行だけ（spec の「該当なし」、README の「該当なし」の書き方）。見出しは変えない | 1,992 → 2,293 |

**ENFORCEABLE の散文を消す条件**: 検査が main にあるものだけ今消す（`toFixed`、`any`、switch 網羅、Spotless、`-Xlint:all -Werror`、無効化テストの grep、必須 PR 節、変更行の変異テスト、README クイックスタートの検査、PR 本文の差分ゲート）。姉妹 spec で入る検査に対応するもの（構造・`@Valid`・`javax`・`type="number"`）は、**姉妹 spec のマージ後に消す**。

- **姉妹 spec のマージ後にこの PR を出す（推奨）**: 付録 B・E は使わず、A・D の全文だけ。
- **こちらを先に出さざるを得ない場合**: 付録 A の末尾に付録 B を、付録 D の末尾に付録 E を足す（どちらも「この節ごと削除」と見出しにある）。姉妹 spec のマージ後、フォローアップの 1 コミットで 2 つの節を削除する。

#### 2. 強制（スクリプトと CI）

- `scripts/check-doc-facts.mjs`（依存なし、`node scripts/check-doc-facts.mjs [--root <dir>]`）。検査対象は AGENTS.md、`**/.cursor/rules/*.mdc`、`docs/DEVELOPMENT.md`、PR テンプレート、README 3 本の 7〜8 ファイル。
  - **FRONTMATTER**: `.mdc` は `alwaysApply: true` か、空でない `globs` か、空でない `description` のどれかが必要（死んだルールの検出）。
  - **REF**: バッククォート / リンクのパス（拡張子つき）、ファイル名、クラス名風の識別子が、追跡されているファイルに存在すること。リンクはリンク元からの相対で解決する。コードフェンス内、プレースホルダ（`*`、`<>`、`YYYY` など）は対象外。
  - **VERSION**: Java（`build.gradle` の toolchain）、Spring Boot（plugin）、Gradle（wrapper）、Next.js（`package-lock.json` が解決した版）、Node（`18..ci.yml` の node-version の範囲）。禁止の文脈（`22 / 24` を併記した行、「使用しない」など）は除外する。
  - テスト `scripts/check-doc-facts.test.mjs`（`node --test`、7 件）が、各ルールを fixture（一時 git リポジトリ）で落とす。
- `check_pr_body.py --diff`（付録 I。5 見出しのチェックの後に実行）:
  - **UNTOUCH**: 「触れないファイル」に書いたパス（glob 可）が diff にあれば失敗。
  - **WEAKEN**: 既存のテストファイルから、アサーションらしい行（`expect(`、`assertThat(`、`delta`、`tolerance`、`@Disabled` など）が、同じ行の再追加なしに消えたとき、「既存テストの変更」が空か「なし」なら失敗。新規ファイルと、行の移動・再整形は対象外。
  - **SPEC-LINK**: 製品コード（`Backend/src/main/`、`Frontend/(app|components|utility|context)/`、テストファイルを除く）を変えるのに、本文に実在する `spec/<日付>-<名>/spec.md` がなく、`spec: 該当なし: <理由>` もなければ失敗。
  - **README-TOUCH**: 製品コードを変えるのに、README か `docs/` の変更がなく、`README: 該当なし: <理由>` もなければ失敗。
  - HTML コメント（テンプレートのヒント）は証拠に数えない。
- `.github/workflows/pr-body.yml`: `fetch-depth: 0`、Node 20、`--diff` ステップ（`BASE_SHA`）、`check-doc-facts` と `node --test` ステップ（付録 J）。

#### 設計の要点
- 数値（バイト数、件数）は、事実としての数を測るためだけに使う。ルールの本文は、バージョン・コマンド・規則の正をコードと設定に置き、文書にコピーしない。
- 検査は「ある・ない」だけを見る（spec や README の**中身の正しさ**は判断のまま）。AGENTS.md に「コードを変えたら README を同じ変更で更新する」「新機能は spec を先に」の 2 行は残す。
- ゲートは偽陽性を避けるため保守的。WEAKEN の正規表現は `delta` や `tolerance` の語を含むので、それらを含む削除行が偽陽性になりうる（その場合は「既存テストの変更」に理由を書けば通る）。

### 検討した他案（Alternatives Considered）

- **案 A**: 散文を削らず、重要な部分を冒頭に集める。採用しなかった理由: 注入量が減らない。
- **案 B**: 削除と強制を別 PR に分ける。採用しなかった理由: 強制のない削除は退行を招き、削除のない強制は注入量を減らさない。ただし姉妹 spec の検査（構造など）だけは別 PR にした。
- **案 C**: markdownlint や既存の link checker を入れる。採用しなかった理由: 依存追加。必要なのはリンクの存在ではなく、ルールの読み込み条件、バージョン、識別子の存在で、数十行のスクリプトで足りる。
- **案 D**: README を AGENTS.md と同様に削る。採用しなかった理由: README は人間向けの正で、`verify-quickstart.sh --readme-only` が検査している。事実の修正だけにする。
- **案 E**: Backend にも変異テストのゲートを入れる。PIT は 2026-11-29 に不採用。

### トレードオフ（Trade-offs）

- **メリット**: 常時注入が 73% 減る。古い事実と死んだルールが CI で落ちる。判断ゲートの機械化できる部分が止まる。
- **デメリット / 受容する制約**: 文書の「正しさ」ではなく「存在」しか見ない。VERSION の正規表現は文章の言い回しに依存する。WEAKEN は偽陽性がありうる。ablation（別作業）で、削った規則の価値を実測するまで、一部の判断ゲート（R 番号）は削らず残す。

---

## 完了条件（Success Criteria）

- [ ] **常時注入バイト数**（AGENTS.md + 常時のルール）が **16,216 B → 4,420 B 以下**（姉妹 spec より前にマージする場合は、構造ルール 2 ブロックを含めて 4,841 B 以下）。`wc -c AGENTS.md .cursor/rules/*.mdc` を PR 本文に貼る。
- [ ] 7 ファイルの群（AGENTS、project_wide、pr-quality-gates、backend、frontend、DEVELOPMENT、PR テンプレート）が 34,332 B → 9,581 B 以下（interim は 10,345 B 以下）。
- [ ] `node scripts/check-doc-facts.mjs` が 0 件で終わる。**整理前の main に同じスクリプトを当てると 14 件**（上の背景の内訳）出ることを PR 本文に貼る。
- [ ] `node --test scripts/check-doc-facts.test.mjs` が 7 件通る。`python3 .github/scripts/check_pr_body.py --self-test` が通る。
- [ ] 実 PR で `check_pr_body.py --diff` が動く。この PR 自身の本文（製品コードを変えない）で通り、次の 3 つの仮の本文でそれぞれ落ちる: 触れないファイルに書いたパスを diff に入れる、`既存テストの変更: なし` のままアサーションを 1 行消す、製品コードを変えて spec / README の記載を抜く。PR 本文の `反証テスト` 表に結果を貼る。
- [ ] 削除対象のファイル（`project_wide.mdc`、`frontend.mdc`）と、置き換え 4 ファイルが「影響範囲」の一覧と完全に一致する。Backend / Frontend のコード、テスト、`.eslintrc.json` の差分は空。
- [ ] `bash scripts/verify-quickstart.sh --readme-only` が通る。
- [ ] 付録のテキストが、そのままのバイト列でリポジトリに入っている（`diff` で確認）。

---

## 影響範囲

| 区分 | ファイル | 内容 |
|---|---|---|
| 置き換え | `AGENTS.md` | 付録 A（+ 条件つきで付録 B） |
| 置き換え | `.cursor/rules/pr-quality-gates.mdc` | 付録 C |
| 置き換え | `Backend/.cursor/rules/backend.mdc` | 付録 D（+ 条件つきで付録 E） |
| 置き換え | `docs/DEVELOPMENT.md` | 付録 F |
| 削除 | `.cursor/rules/project_wide.mdc`、`Frontend/.cursor/rules/frontend.mdc` | |
| 新規 | `scripts/check-doc-facts.mjs`、`scripts/check-doc-facts.test.mjs` | 付録 G・H |
| 変更 | `.github/scripts/check_pr_body.py`（+162 行）、`.github/workflows/pr-body.yml` | 付録 I・J |
| 変更 | `.github/PULL_REQUEST_TEMPLATE.md`（ヒント 2 行） | 付録 K |
| 変更（事実のみ） | `README.md`（1 行）、`Backend/README.md`（1 行）、`Frontend/README.md`（2 行） | 付録 K |
| spec | `spec/20261206-doc-prune-and-fact-lint/spec.md`、`spec/spec.md`（索引に 1 行） | 姉妹 spec も 1 行足すので、後に出た PR がリベースする |

触れないもの: `Backend/src/**`、`Frontend/**` のコードとテスト、`.eslintrc.json`、`ci.yml`、`Backend/build.gradle`、`ApiContractTest.java`、`README` の事実以外の文。

### 姉妹 spec との関係
- **ファイルは重ならない**（`spec/spec.md` の索引 1 行を除く）。
- **マージ順**: 姉妹 spec → この spec（推奨）。この PR は、リベース時に付録 B・E のブロックが残っていないことを確認する。
- **逆順**になる場合: 姉妹 spec の PR 本文が、この PR の差分ゲートに通る必要がある。姉妹 spec は製品コード（`<input type="number">` へのコメント）を変えるので、本文に spec のパスと `README: 該当なし: lint 抑止コメントとテストのみで挙動を変えない` を入れる（姉妹 spec に書いてある）。

### リポジトリの外（このリポジトリには入らない。PdM が持つ）
起動プロンプトのセルフチェックとレビュー手順は、このリポジトリの外にある。マージ後の状態は `launch-prompt-selfcheck.pruned.md` と `reviewer-playbook.pruned.md`（それぞれ NOTES つき。原本は残す）。

| 項目 | 今消す | 待つ |
|---|---|---|
| セルフチェック 9、11、22 | 削除 | — |
| セルフチェック 6（触れないファイル）、10（README） | | この spec のマージ後に縮める |
| セルフチェック 14（number 入力） | | 姉妹 spec のマージ後に縮める |
| 手順 64–66、68、103–105 | 削除 | — |
| 手順 39（触れないファイル）、107（README） | | この spec のマージ後に縮める |
| 手順 81（number 入力） | | 姉妹 spec のマージ後に縮める |

---

## 実装計画

### Phase 1（1 PR）

1. 姉妹 spec がマージされているか確認し、付録 B・E を使うかを決める。
2. 付録 A・C・D・F を、指定パスにそのままコピーする。`.cursor/rules/project_wide.mdc` と `Frontend/.cursor/rules/frontend.mdc` を `git rm` する。
3. 付録 G・H を `scripts/` に置く。付録 I・J・K を適用する。
4. README 3 本の事実を直す（付録 K）。
5. `node scripts/check-doc-facts.mjs`、`node --test scripts/check-doc-facts.test.mjs`、`check_pr_body.py --self-test`、`verify-quickstart.sh --readme-only` を実行する。
6. 整理前の main に check-doc-facts を当てて 14 件を確認し、PR 本文に貼る。
7. バイト数を測って PR 本文に貼る。

---

## 検証

プロトタイプ（main `b49997b` + この spec の変更 + 姉妹 spec の変更を一緒に適用した作業ツリー）で実測済み。

| チェック | 結果 |
|---|---|
| `node scripts/check-doc-facts.mjs`（整理後） | ok（8 ファイル） |
| 同（整理前の main） | 14 件（FRONTMATTER 1、REF 6、VERSION 7） |
| `node --test scripts/check-doc-facts.test.mjs` | 7 件通る |
| `python3 .github/scripts/check_pr_body.py --self-test` | ok（UNTOUCH、WEAKEN の 3 通り、SPEC-LINK、コメントは証拠でない、README-TOUCH） |
| `bash scripts/verify-quickstart.sh --readme-only` | ok |
| 姉妹 spec 込みの Frontend（tsc、lint、format、jest 485 件） | 通る |
| 姉妹 spec 込みの Backend（spotlessCheck、test） | 通る |

反証（実装時に再実行して PR 本文に貼る）:

| 規則 | 違反の作り方 | 結果 |
|---|---|---|
| FRONTMATTER | `.mdc` に `alwaysApply: false` だけ書く | テスト 2 件目（dead rule）が落ちる。フロントマターなしも別テスト |
| REF | `.cursor/rules/x.mdc` から `../docs/DEVELOPMENT.md`（実際の `project_wide.mdc` の誤り） | テスト 4 件目が落ちる。`../../docs/` は通る |
| VERSION | Next.js 14.2.15、Java 22、Spring Boot 3.3.2、Node 16 / 22 | テスト 5〜7 件目が落ちる |
| UNTOUCH / WEAKEN / SPEC-LINK / README-TOUCH | `--self-test` のとおり | 落ちる |

---

## 未解決事項（Unresolved Questions）

- 付録 B・E の「姉妹 spec のマージ後に削除」を、フォローアップ PR にするか、この PR のリベース時に一緒にやるか。推奨は後者（この PR を姉妹の後に出す）。
- ablation（`doc-audit/ablation-design.md`）は、この PR と姉妹 PR がマージされた後の main で A / B / C を作り直す。それまでは、残した R 番号の判断ゲートの一部を、実測前に削るかどうかを判断しない。
- WEAKEN の偽陽性率は、実際の PR 20 件程度で観察したい。
- README の Node の記述は、範囲チェック（18..20）に収まるため変更していない。
- `pr-body.yml` の YAML は、ローカルでは構文を検証していない（PyYAML がない）。GitHub Actions 上で確認する。

---

## 付録 A: `AGENTS.md`（置き換え、全文）

````markdown
# Horus: Agent Guidelines

日本のレーダー管制シミュレータ。Backend = Uranus（Spring Boot / Java）、Frontend = Omotenus（Next.js）。バージョン・コマンド・lint 規則の正はコードと設定（`Backend/build.gradle`、`Frontend/package.json`、`Frontend/.eslintrc.json`、`.github/workflows/`）。ここには書かない。Java は 21 のみ（22 / 24 は使わない）。

## 進め方

- 新機能・設計変更の前に spec を書く（`npm run spec:new <slug>`、書式は `docs/DEVELOPMENT.md`）。
- コードを変えたら、該当する README（ルート / Backend / Frontend）を同じ変更で更新する。
- フックと CI が最終ゲート。`--no-verify` は使わない。PR 本文の必須節は `.github/PULL_REQUEST_TEMPLATE.md`。判断ゲートは `.cursor/rules/pr-quality-gates.mdc`（R1–R10）。

## テスト（レビューで繰り返し落ちた点）

- 変えた振る舞いごとに、戻すと落ちるテストを書く。コンポーネントやハンドラ越しに確かめる。テストは製品コードを import し、ロジックをコピーしない。
- 2 値のどちらを使ったかを見るテストは、2 値が異なる fixture にする。「ちょうど」は境界そのもの（許容誤差なし）で固定し、`<` と `<=` を内側・境界・外側で分ける。
- 入力欄は、確定経路（blur / Enter / ボタン / 他欄の blur）ごとに、受理と拒否の両方をテストする（`Frontend/test-utils/commit.ts`）。表示は送信値を変えない。
- 新しいエラー表示は、編集・対象の切替・成功のそれぞれで消えることをテストする。
- 既存テストの期待値・許容差を、spec にない理由で弱めない。
- README と PR 本文には、最終 head で測った事実だけを書く。未実装を書かない。

## 注意

- ドメイン定数は、型付きの単一ソース（Backend は `shared/constants/*`、Frontend は各カタログと型）に置く。`config/globals/GlobalConstants` は参照ゼロの遺物。
- 訓練用近似（間隔基準、MSAW 区域など）は公式基準ではない。その旨を保つ。
````

## 付録 B: AGENTS.md の末尾に足すブロック（姉妹 spec より先にマージする場合のみ。全文）

````markdown

## 構造ルール（spec 20261206-code-rule-checks のマージ後に、この節ごと削除）

- 依存は一方向（Clean Architecture）: `domain` は Spring に依存せず、`domain` / `application` は `interfaces` / `infrastructure` に依存を足さない。
- API 境界の `@RequestBody` には `@Valid` を付ける。`javax.*` ではなく `jakarta.*`。
- `<input type="number">` を増やさない。
````

## 付録 C: `.cursor/rules/pr-quality-gates.mdc`（置き換え、全文）

````markdown
---
description: Judgment-only review gates R1-R10 (mechanical gates live in CI)
globs:
alwaysApply: true
---

# PR 判断ゲート（R 番号は PR テンプレートの欄に対応）

機械で検査できるもの（lint、型、Spotless、`toFixed`、変更行の変異テスト、PR 本文の必須節、触れないファイル、既存テストの弱体化、spec / README の同伴）は CI が止める。ここには人の判断だけを書く。

- **R1 反証**: 変えた振る舞いごとに、戻すと落ちるテストを置き、PR 本文の表（`振る舞い | 戻し方 | 落ちるテスト`）に載せる。ヘルパー単体ではなく、それを配線するコンポーネントやハンドラ越しに。
- **R2 異なる値**: どちらを使ったかを見るテストは、先に `expect(a).not.toBe(b)` で 2 値が違うことを示す。
- **R3 境界**: 「ちょうど」は許容誤差なし。作れないなら名前から「ちょうど」を外す。
- **R4 確定経路**: 触った入力の blur / Enter / ボタン / 他欄 blur / 並べ替え / 選択変更ごとに、受理（保存）と拒否（送信なし）のテスト。PR 本文は `欄 | 経路 | テスト`。
- **R5 表示は送信値を変えない**: 未編集の focus→blur は何も確定しない。他欄の編集は元の値を送る。
- **R7 既存テストを弱めない**: 期待値を変える、許容差を広げる、失敗ケースを除く、評価点を動かす場合は、spec の根拠行を引用して「既存テストの変更」に書く。根拠がなければやらない。
- **R8 エラーの寿命**: 新しいエラーは編集・対象切替・成功で消える。
- **R9 実測だけ**: README と PR 本文の数値・挙動は最終 head で測ったもの。未実装を書かない。
- **R10 出力を添える**: 最終 head の `typecheck` / `lint` / `format:check` / `test` / `build`（Backend は `spotlessCheck test`）の末尾とテスト件数を貼る。
- **変異テスト**: 未検出変異は PR 本文で `テスト追加` / `equivalent: <理由>` / `既存・範囲外` に分ける。`// Stryker disable next-line` には理由を書く。
````

## 付録 D: `Backend/.cursor/rules/backend.mdc`（置き換え、全文）

````markdown
---
description: Backend (Uranus) judgment rules
globs:
  - "Backend/**/*.java"
  - "Backend/**/*.yml"
  - "Backend/**/*.yaml"
  - "Backend/**/*.properties"
  - "Backend/build.gradle"
alwaysApply: false
---

# Backend

- ドメイン例外（`domain/exception`）を使い、`GlobalExceptionHandler` に変換させる。握り直さない。
- 角度の正規化・測地計算は `shared/utility`（`MathUtils`、`GeodeticUtils` など）にある。同じ式を書き足す前に探す。
- `CommercialAircraft` は可変。複数スレッドから触る経路を増やすときは同期を考える。
````

## 付録 E: backend.mdc の末尾に足すブロック（姉妹 spec より先にマージする場合のみ。全文）

````markdown

## 構造ルール（spec 20261206-code-rule-checks のマージ後に、この節ごと削除）

- Clean Architecture: 依存は内向き。`domain` は Spring に依存せず、`domain` / `application` は `interfaces` / `infrastructure` に依存を足さない。
- `@RequestBody` には `@Valid`。`javax.*` ではなく `jakarta.*`。
````

## 付録 F: `docs/DEVELOPMENT.md`（置き換え、全文）

````markdown
# Horus 開発方針

## 実装計画（spec）の作成

新機能・リファクタリング・設計変更を実施する際は、**必ず spec を作成**してください。

### spec の形式

- **パス**: `spec/YYYYMMDD-xxxxxx/spec.md`（YYYYMMDD は作成日または着手予定日、xxxxxx は内容を表すスラッグ）
- **メタデータ**: Status, Author, Date（RFC/ADR 形式）
- **概要・背景・課題**: 問題の定義、なぜ今か
- **方針**: 決定方針、検討した他案、トレードオフ（MADR 風）
- **完了条件**: 測定可能な Success Criteria（Google Design Doc 風）
- **影響範囲・実装計画**: Phase ごとのステップ
- **検証・未解決事項**: テスト方針、残課題

| 原則 | 内容 |
|------|------|
| **問題ファースト** | 「なぜ」を先に、解決策は後で |
| **他案の検討** | 採用しなかった案と理由を書く |
| **トレードオフの明示** | メリット・デメリットと、受容する制約を書く |
| **測定可能な条件** | 「速い」「使いやすい」ではなく具体的な完了条件 |
| **実装中立** | 可能な範囲で What/Why を中心に、How は設計に委ねる |

### 新規作成

```bash
npm run spec:new <スラッグ>   # spec/YYYYMMDD-<スラッグ>/spec.md を作成（日付は実行日）
```

## レビュー品質ゲート

判断ゲートは [pr-quality-gates.mdc](../.cursor/rules/pr-quality-gates.mdc)（R1–R10）。PR 本文の必須節は [PR テンプレート](../.github/PULL_REQUEST_TEMPLATE.md)、検査は `.github/scripts/check_pr_body.py`（ローカル: `PR_BODY='...' python3 .github/scripts/check_pr_body.py`、`--self-test`）。変更行の変異テスト: `cd Frontend && npm run test:mutation:changed -- --base origin/main`（`utility/**` は Survived / NoCoverage で CI 失敗、他は報告のみ）。

整数表示は `formatDisplayWholeNumber`、TCPA 秒は `formatTcpaSecondsLabel`（ESLint が非テストの `toFixed(0)` を禁止）。

## 関連ドキュメント

- [Backend README](../Backend/README.md)
- [Frontend README](../Frontend/README.md)
- [20261129-review-quality-gates](../spec/20261129-review-quality-gates/spec.md) — 本ゲートの spec
````

## 付録 G: `scripts/check-doc-facts.mjs`（新規、全文）

````js
#!/usr/bin/env node
// Documentation fact lint for agent-facing and README text. No dependencies.
//   node scripts/check-doc-facts.mjs [--root <dir>]
// Checks (exit 1 on any finding):
//   FRONTMATTER  every *.mdc has alwaysApply: true, or non-empty globs, or non-empty description
//   REF          backticked / linked repo paths exist (relative links resolve from the linking file)
//   VERSION      Java / Spring Boot / Gradle / Next.js / Node versions equal their source of truth
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const rootArg = process.argv.indexOf("--root");
const ROOT = path.resolve(rootArg >= 0 ? process.argv[rootArg + 1] : path.join(import.meta.dirname, ".."));

const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const trackedSet = new Set(tracked);
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const DOC_FILES = tracked.filter(
  (f) =>
    f === "AGENTS.md" ||
    /(^|\/)\.cursor\/rules\/[^/]+\.mdc$/.test(f) ||
    f === "docs/DEVELOPMENT.md" ||
    f === ".github/PULL_REQUEST_TEMPLATE.md" ||
    /^(Backend\/|Frontend\/)?README\.md$/.test(f)
);

const findings = [];
const add = (file, line, rule, msg) => findings.push(`${file}${line ? ":" + line : ""}: [${rule}] ${msg}`);

// ---- FRONTMATTER -------------------------------------------------------------------------
export function frontmatterProblem(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return "no YAML frontmatter";
  const fm = m[1];
  if (/^alwaysApply:\s*true\s*$/m.test(fm)) return null;
  const globs = fm.match(/^globs:[ \t]*(.*)$/m);
  const hasGlobs = (globs && globs[1].trim() !== "") || /^globs:\s*\n\s+- \S/m.test(fm);
  const desc = fm.match(/^description:[ \t]*(.*)$/m);
  const hasDesc = desc && desc[1].trim() !== "";
  return hasGlobs || hasDesc ? null : "alwaysApply is not true and neither globs nor description is set (rule can only be @-mentioned: dead)";
}
for (const f of DOC_FILES.filter((f) => f.endsWith(".mdc"))) {
  const problem = frontmatterProblem(read(f));
  if (problem) add(f, 0, "FRONTMATTER", problem);
}

// ---- REF ---------------------------------------------------------------------------------
const SKIP_PREFIX = /^(https?:|mailto:|\/|--|-|\$|@|#)/;
const PLACEHOLDER = /[*<>{}()=,;|[\]…]|\.\.\.|YYYY|xxxx/i;
const classNames = new Set(tracked.filter((t) => /\.(java|ts|tsx)$/.test(t)).map((t) => path.basename(t).replace(/\.[^.]+$/, "")));
let sourceText = null;
const sources = () => (sourceText ??= tracked.filter((t) => /\.(java|ts|tsx)$/.test(t) && !t.startsWith("spec/")).map(read).join("\n"));
export function resolves(tok, docFile) {
  const bare = tok.startsWith("./") ? tok.slice(2) : tok;
  const candidates = [bare, path.posix.normalize(path.posix.join(path.posix.dirname(docFile), tok)), "Backend/" + bare, "Frontend/" + bare];
  return candidates.some((c) => trackedSet.has(c) || tracked.some((t) => t.startsWith(c.replace(/\/$/, "") + "/") || t.endsWith("/" + c)));
}
for (const f of DOC_FILES) {
  const lines = read(f).split("\n");
  let fence = false;
  lines.forEach((line, i) => {
    if (line.startsWith("```")) fence = !fence;
    if (fence) return;
    for (const m of line.matchAll(/`([^`\s]+)`|\]\(([^)#\s]+)\)/g)) {
      const tok = m[1] ?? m[2];
      if (SKIP_PREFIX.test(tok) || PLACEHOLDER.test(tok)) continue;
      if (tok.includes("/") && /\.\w{1,5}$/.test(tok)) {
        if (!resolves(tok, f)) add(f, i + 1, "REF", `missing path ${tok}`);
      } else if (/^[A-Za-z0-9_.-]+\.(java|ts|tsx|md|mdc|json|sh|py|mjs|yml|yaml)$/.test(tok)) {
        if (!trackedSet.has(tok) && !tracked.some((t) => path.basename(t) === tok)) add(f, i + 1, "REF", `missing file ${tok}`);
      } else if (/^[A-Z][A-Za-z0-9]+(Service|Controller|Dto|Exception|Utils|Detector|Repository|Factory|Config|Handler|Test|Converter|Mapper|Manager)$/.test(tok)) {
        if (!classNames.has(tok) && !sources().includes(tok)) add(f, i + 1, "REF", `unknown identifier ${tok}`);
      }
    }
  });
}

// ---- VERSION -----------------------------------------------------------------------------
export function truth(root = ROOT) {
  const rd = (r) => readFileSync(path.join(root, r), "utf8");
  const t = {};
  t.java = rd("Backend/build.gradle").match(/JavaLanguageVersion\.of\((\d+)\)/)?.[1];
  t.boot = rd("Backend/build.gradle").match(/id 'org\.springframework\.boot' version '([\d.]+)'/)?.[1];
  t.gradle = rd("Backend/gradle/wrapper/gradle-wrapper.properties").match(/gradle-([\d.]+)-bin\.zip/)?.[1];
  const lock = JSON.parse(rd("Frontend/package-lock.json"));
  t.next = lock.packages?.["node_modules/next"]?.version;
  t.node = rd(".github/workflows/ci.yml").match(/node-version:\s*"?(\d+)/)?.[1];
  return t;
}
const NEGATIVE_CONTEXT = /禁止|使用しない|使用しないで|互換性|ではなく|DO NOT|NOT|never|not /i;
export function versionProblems(line, t) {
  const out = [];
  // A line naming both 22 and 24 is a prohibition list ("Java 22/24 are not supported"); anything else must be the toolchain version.
  const prohibitionList = /\b22\b/.test(line) && /\b24\b/.test(line);
  for (const m of line.matchAll(/\b(?:Java|JDK)\s*(\d+)(?:\s*[/／]\s*(\d+))?/g)) {
    if (NEGATIVE_CONTEXT.test(line) || prohibitionList) continue;
    if (m[1] !== t.java || (m[2] && m[2] !== t.java)) out.push(`Java ${m[0].replace(/^\D+/, "")} (build.gradle toolchain is ${t.java})`);
  }
  for (const m of line.matchAll(/Spring Boot\s*(\d+(?:\.\d+){0,2})/g)) {
    if (!t.boot.startsWith(m[1]) || (m[1].split(".").length === 3 && m[1] !== t.boot)) out.push(`Spring Boot ${m[1]} (build.gradle is ${t.boot})`);
  }
  for (const m of line.matchAll(/Gradle\s*(\d+\.\d+(?:\.\d+)?)/g)) {
    if (m[1].split(".").length === 3 && m[1] !== t.gradle) out.push(`Gradle ${m[1]} (wrapper is ${t.gradle})`);
    if (m[1].split(".").length === 2 && !t.gradle.startsWith(m[1] + ".")) out.push(`Gradle ${m[1]} (wrapper is ${t.gradle})`);
  }
  for (const m of line.matchAll(/Next(?:\.js)?\s*(\d+(?:\.\d+){0,2})/g)) {
    if (!(t.next + ".").startsWith(m[1] + ".") && !(t.next === m[1])) out.push(`Next.js ${m[1]} (package-lock resolves ${t.next})`);
  }
  // "Node 18 以上" style minimums are fine between Next 14's floor (18) and the CI version.
  for (const m of line.matchAll(/Node(?:\.js)?\s*(\d+)/g)) {
    if (Number(m[1]) < 18 || Number(m[1]) > Number(t.node)) out.push(`Node ${m[1]} (supported range is 18..${t.node}; ci.yml uses ${t.node})`);
  }
  return out;
}
const T = truth();
for (const [k, v] of Object.entries(T)) if (!v) add("scripts/check-doc-facts.mjs", 0, "VERSION", `could not read source of truth for ${k}`);
if (Object.values(T).every(Boolean)) {
  for (const f of DOC_FILES) {
    read(f).split("\n").forEach((line, i) => {
      for (const p of versionProblems(line, T)) add(f, i + 1, "VERSION", p);
    });
  }
}

if (findings.length) {
  console.error(findings.join("\n"));
  console.error(`\ncheck-doc-facts: ${findings.length} finding(s)`);
  process.exit(1);
}
console.log(`check-doc-facts: ok (${DOC_FILES.length} files)`);
````

## 付録 H: `scripts/check-doc-facts.test.mjs`（新規、全文）

````js
// node --test scripts/check-doc-facts.test.mjs
// Each case builds a throwaway git repo and proves check-doc-facts.mjs fails on a constructed violation.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const SCRIPT = path.join(import.meta.dirname, "check-doc-facts.mjs");

function fixture(extra = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "docfacts-"));
  const files = {
    "Backend/build.gradle": "plugins {\n\tid 'org.springframework.boot' version '4.1.3'\n}\njava { toolchain { languageVersion = JavaLanguageVersion.of(21) } }\n",
    "Backend/gradle/wrapper/gradle-wrapper.properties": "distributionUrl=https\\://services.gradle.org/distributions/gradle-8.14.8-bin.zip\n",
    "Frontend/package-lock.json": JSON.stringify({ packages: { "node_modules/next": { version: "14.2.35" } } }),
    ".github/workflows/ci.yml": 'node-version: "20"\n',
    "README.md": "Java 21 と Node.js 18 以上。Next.js 14.2.35、Spring Boot 4.1.3、Gradle 8.14.8。Java 22 / 24 は使わない。\n",
    "docs/DEVELOPMENT.md": "# dev\n",
    ".cursor/rules/ok.mdc": "---\ndescription: x\nglobs:\nalwaysApply: false\n---\nbody\n",
    ...extra,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
}
const run = (dir) => spawnSync("node", [SCRIPT, "--root", dir], { encoding: "utf8" });

test("clean fixture passes", () => {
  const r = run(fixture());
  assert.equal(r.status, 0, r.stderr);
});

test("a rule with alwaysApply false and no globs/description is rejected (dead rule)", () => {
  const r = run(fixture({ ".cursor/rules/dead.mdc": "---\ndescription:\nglobs:\nalwaysApply: false\n---\nbody\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[FRONTMATTER\] alwaysApply is not true/);
});

test("a rule without frontmatter is rejected", () => {
  const r = run(fixture({ ".cursor/rules/none.mdc": "just text\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no YAML frontmatter/);
});

test("a relative link that does not resolve from the linking file is rejected (the real project_wide.mdc bug)", () => {
  const bad = run(fixture({ ".cursor/rules/link.mdc": "---\nalwaysApply: true\n---\n[x](../docs/DEVELOPMENT.md)\n" }));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /\[REF\] missing path \.\.\/docs\/DEVELOPMENT\.md/);
  const good = run(fixture({ ".cursor/rules/link.mdc": "---\nalwaysApply: true\n---\n[x](../../docs/DEVELOPMENT.md)\n" }));
  assert.equal(good.status, 0, good.stderr);
});

test("a stale Next.js version is rejected", () => {
  const r = run(fixture({ "README.md": "Next.js 14.2.15 を使う。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[VERSION\] Next\.js 14\.2\.15 \(package-lock resolves 14\.2\.35\)/);
});

test("Java 22 as a supported version and Spring Boot 3.3.2 are rejected", () => {
  const r = run(fixture({ "README.md": "Java 22 で動く。Spring Boot 3.3.2。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Java 22/);
  assert.match(r.stderr, /Spring Boot 3\.3\.2/);
});

test("Node 16 and Node 22 are outside the supported range", () => {
  const r = run(fixture({ "README.md": "Node.js 16 以上。Node 22 推奨。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Node 16/);
  assert.match(r.stderr, /Node 22/);
});
````

## 付録 I: `.github/scripts/check_pr_body.py`（差分）

````diff
diff --git a/.github/scripts/check_pr_body.py b/.github/scripts/check_pr_body.py
index 07b983f..63c1e9a 100644
--- a/.github/scripts/check_pr_body.py
+++ b/.github/scripts/check_pr_body.py
@@ -4,12 +4,15 @@
 Usage:
   PR_BODY='...' python3 .github/scripts/check_pr_body.py
   python3 .github/scripts/check_pr_body.py --self-test
+  PR_BODY='...' BASE_SHA=<sha> python3 .github/scripts/check_pr_body.py --diff   # + diff gates
 """
 
 from __future__ import annotations
 
+import fnmatch
 import os
 import re
+import subprocess
 import sys
 
 HEADINGS = [
@@ -126,11 +129,129 @@ def validate_pr_body(body: str) -> list[str]:
     return failures
 
 
+# ---------------------------------------------------------------------------
+# Diff gates (need the PR's changed files and diff; run with --diff)
+# ---------------------------------------------------------------------------
+
+PRODUCTION_RE = re.compile(
+    r"^(Backend/src/main/|Frontend/(app|components|utility|context)/)"
+)
+TEST_FILE_RE = re.compile(r"(^Backend/src/test/|\.test\.tsx?$|\.spec\.tsx?$)")
+README_RE = re.compile(r"(^|/)README(\.md)?$|^docs/")
+SPEC_PATH_RE = re.compile(r"spec/\d{8}-[\w-]+/spec\.md")
+ASSERTION_RE = re.compile(
+    r"\b(expect\(|assert\w*\(|assertThat\(|\.toBe\w*\(|\.toEqual\(|\.toHaveBeen\w*\(|"
+    r"isEqualTo\(|isCloseTo\(|within\(|offset\(|Offset\.|delta|tolerance|\.skip\(|@Disabled|xit\()",
+    re.I,
+)
+PATHISH_RE = re.compile(r"^[A-Za-z0-9_.@\-/*{}\[\]]+$")
+
+
+def is_production(path: str) -> bool:
+    return bool(PRODUCTION_RE.match(path)) and not TEST_FILE_RE.search(path)
+
+
+def section_text(body: str, heading: str) -> str:
+    raw = parse_sections(body).get(heading)
+    return strip_comments(raw) if raw is not None else ""
+
+
+def untouched_paths(body: str) -> list[str]:
+    """Path-like first tokens of the 「触れないファイル」 block (fences removed). Template TODO is ignored."""
+    text = section_text(body, "## 触れないファイル")
+    out: list[str] = []
+    for line in text.splitlines():
+        line = line.strip().lstrip("-*").strip()
+        if not line or line.startswith("```") or line.startswith("("):
+            continue
+        token = line.split()[0]
+        if token == "|":
+            continue
+        if PATHISH_RE.match(token) and ("/" in token or "*" in token):
+            out.append(token)
+    return out
+
+
+def removed_assertion_lines(diff_by_file: dict[str, str], new_files: set[str]) -> list[str]:
+    """Removed assertion lines in pre-existing test files that were not re-added verbatim (moved lines are fine)."""
+    hits: list[str] = []
+    for path, diff in diff_by_file.items():
+        if not TEST_FILE_RE.search(path) or path in new_files:
+            continue
+        removed, added = [], set()
+        for ln in diff.splitlines():
+            if ln.startswith("---") or ln.startswith("+++"):
+                continue
+            norm = re.sub(r"\s+", " ", ln[1:]).strip()
+            if ln.startswith("-") and ASSERTION_RE.search(ln):
+                removed.append(norm)
+            elif ln.startswith("+"):
+                added.add(norm)
+        hits += [f"{path}: {r}" for r in removed if r not in added]
+    return hits
+
+
+def validate_diff_gates(
+    body: str, changed: list[str], diff_by_file: dict[str, str], new_files: set[str]
+) -> list[str]:
+    failures: list[str] = []
+    # UNTOUCH: nothing listed under 「触れないファイル」 may appear in the diff
+    for pat in untouched_paths(body):
+        hit = [f for f in changed if fnmatch.fnmatch(f, pat) or f == pat or f.startswith(pat.rstrip("/") + "/")]
+        if hit:
+            failures.append(f"触れないファイル lists {pat} but the diff changes {hit[0]}")
+    # WEAKEN: removed/changed assertions in existing tests need a non-なし 「既存テストの変更」
+    weakened = removed_assertion_lines(diff_by_file, new_files)
+    if weakened and section_text(body, "## 既存テストの変更") in ("", "なし"):
+        failures.append(
+            "既存テストの変更 is なし but existing assertions were removed/changed: " + weakened[0]
+        )
+    production = [f for f in changed if is_production(f)]
+    if production:
+        plain = strip_comments(body)  # HTML comments (template hints) never count as evidence
+        # SPEC-LINK
+        linked = [m for m in SPEC_PATH_RE.findall(plain) if m in changed or os.path.exists(m)]
+        if not linked and not re.search(r"^spec\s*[:：]\s*該当なし\s*[:：]\s*\S", plain, flags=re.M):
+            failures.append(
+                "production code changed but the body names no existing spec/<dir>/spec.md "
+                "(or a line 'spec: 該当なし: <理由>')"
+            )
+        # README-TOUCH
+        if not any(README_RE.search(f) for f in changed) and not re.search(
+            r"^README\s*[:：]\s*該当なし\s*[:：]\s*\S", plain, flags=re.M
+        ):
+            failures.append(
+                "production code changed but no README*.md / docs/ file changed "
+                "(or a line 'README: 該当なし: <理由>')"
+            )
+    return failures
+
+
+def git_inputs(base: str) -> tuple[list[str], dict[str, str], set[str]]:
+    def git(*args: str) -> str:
+        return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout
+
+    rng = f"{base}...HEAD"
+    changed, new_files = [], set()
+    for ln in git("diff", "--name-status", "--no-renames", rng).splitlines():
+        status, path = ln.split("\t", 1)
+        changed.append(path)
+        if status.startswith("A"):
+            new_files.add(path)
+    diff_by_file = {
+        f: git("diff", "-U0", "--no-renames", rng, "--", f) for f in changed if TEST_FILE_RE.search(f)
+    }
+    return changed, diff_by_file, new_files
+
+
 def main(argv: list[str]) -> int:
     if "--self-test" in argv:
         return run_self_test()
     body = os.environ.get("PR_BODY") or ""
     failures = validate_pr_body(body)
+    if "--diff" in argv and not failures:
+        base = os.environ.get("BASE_SHA") or "origin/main"
+        failures = validate_diff_gates(body, *git_inputs(base))
     if failures:
         print("PR body check failed:")
         for f in failures:
@@ -140,6 +261,46 @@ def main(argv: list[str]) -> int:
     return 0
 
 
+def run_diff_gate_self_test(filled: str) -> None:
+    prod = "Backend/src/main/java/x/Foo.java"
+    test = "Backend/src/test/java/x/FooTest.java"
+    spec = "spec/20261206-x/spec.md"
+    ok_body = filled + "\n関連 spec: " + spec + "\nREADME: 該当なし: 内部のみ\n"
+    changed = [prod, test, spec]
+    assert validate_diff_gates(ok_body, changed, {}, {test, spec}) == []
+
+    # UNTOUCH: listing a changed path under 触れないファイル fails
+    bad = ok_body.replace("(empty diff)", "Backend/src/main/**\n")
+    assert any("触れないファイル" in f for f in validate_diff_gates(bad, changed, {}, set())), "untouch"
+    clean = ok_body.replace("(empty diff)", "Frontend/**\n")
+    assert validate_diff_gates(clean, changed, {}, set()) == []
+
+    # WEAKEN: removed assertion with 既存テストの変更: なし fails; moved line or filled section passes
+    d = "--- a/t\n+++ b/t\n-    expect(x).toBeCloseTo(1.5, 2);\n+    expect(x).toBeCloseTo(1.5, 0);\n"
+    assert any("既存テストの変更" in f for f in validate_diff_gates(ok_body, changed, {test: d}, set())), "weaken"
+    moved = "--- a/t\n+++ b/t\n-    expect(x).toBe(1);\n+  expect(x).toBe(1);\n"
+    assert validate_diff_gates(ok_body, changed, {test: moved}, set()) == []
+    explained = ok_body.replace("## 既存テストの変更\nなし", "## 既存テストの変更\nFooTest: 許容差を spec 4-2 に合わせた")
+    assert validate_diff_gates(explained, changed, {test: d}, set()) == []
+    assert validate_diff_gates(ok_body, changed, {test: d}, {test}) == []  # new file: nothing "existing"
+
+    # SPEC-LINK
+    no_spec = ok_body.replace("関連 spec: " + spec, "")
+    assert any("spec" in f for f in validate_diff_gates(no_spec, [prod, test], {}, set())), "spec"
+    na_spec = no_spec + "\nspec: 該当なし: 1 行の typo 修正\n"
+    assert not any("spec" in f for f in validate_diff_gates(na_spec, [prod, test], {}, set()))
+    assert validate_diff_gates(no_spec, [test], {}, set()) == []  # test-only PR needs no spec
+
+    # a template hint inside an HTML comment is not evidence
+    hint = no_spec + "\n<!-- spec: 該当なし: x -->\n"
+    assert any("spec" in f for f in validate_diff_gates(hint, [prod, test], {}, set())), "comment"
+
+    # README-TOUCH
+    no_readme = ok_body.replace("README: 該当なし: 内部のみ", "")
+    assert any("README" in f for f in validate_diff_gates(no_readme, changed, {}, set())), "readme"
+    assert validate_diff_gates(no_readme, changed + ["Backend/README.md"], {}, set()) == []
+
+
 def run_self_test() -> int:
     filled = """## 反証テスト
 | 振る舞い | 戻し方 | 落ちるテスト |
@@ -289,6 +450,7 @@ done
         "該当なし without reason" in f for f in validate_pr_body(nashi2)
     ), validate_pr_body(nashi2)
 
+    run_diff_gate_self_test(filled)
     print("check_pr_body self-test: ok")
     return 0
````

## 付録 J: `.github/workflows/pr-body.yml`（置き換え、全文）

````yaml
name: PR body

on:
  pull_request:
    types: [opened, edited, synchronize, reopened]

permissions:
  contents: read

jobs:
  required-sections:
    name: Required PR sections
    runs-on: ubuntu-latest
    timeout-minutes: 3
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Check required headings are filled
        env:
          PR_BODY: ${{ github.event.pull_request.body }}
        run: |
          set -euo pipefail
          python3 .github/scripts/check_pr_body.py
          python3 .github/scripts/check_pr_body.py --self-test

      - name: Check diff gates (untouched files, weakened assertions, spec, README)
        env:
          PR_BODY: ${{ github.event.pull_request.body }}
          BASE_SHA: ${{ github.event.pull_request.base.sha }}
        run: python3 .github/scripts/check_pr_body.py --diff

      - name: Check documentation facts (rule frontmatter, paths, versions)
        run: |
          set -euo pipefail
          node scripts/check-doc-facts.mjs
          node --test scripts/check-doc-facts.test.mjs
````

## 付録 K: PR テンプレートのヒントと README の事実（差分）

````diff
diff --git a/.github/PULL_REQUEST_TEMPLATE.md b/.github/PULL_REQUEST_TEMPLATE.md
index 4642da1..2dcc410 100644
--- a/.github/PULL_REQUEST_TEMPLATE.md
+++ b/.github/PULL_REQUEST_TEMPLATE.md
@@ -30,7 +30,7 @@
 
 ## 関連 issue / 実装計画
 
-<!-- 関連する issue 番号や spec のドキュメントを記載。例: spec [flight-plan](spec/YYYYMMDD-flight-plan/spec.md) -->
+<!-- 関連する issue 番号や spec のドキュメントを記載。例: spec [flight-plan](spec/YYYYMMDD-flight-plan/spec.md)。製品コード（Backend/src/main、Frontend の app / components / utility / context）を変える PR は spec のパスが必須。無ければ行頭に「spec: 該当なし: <理由>」 -->
 
 -
 
@@ -78,4 +78,4 @@ TODO
 
 ## 備考
 
-<!-- レビュアーへの補足、破壊的変更の有無など -->
+<!-- レビュアーへの補足、破壊的変更の有無など。製品コードを変えて README を触らない PR は、行頭に「README: 該当なし: <理由>」 -->
diff --git a/README.md b/README.md
index f16b56e..4433d3d 100644
--- a/README.md
+++ b/README.md
@@ -61,7 +61,7 @@ docker compose up --build
    - 詳細は `Backend/README.md` を参照
 
 2. **オモテノス (Omotenus)** - フロントエンド
-   - TypeScript + Next.js 14.2.15で実装（BFF として Java バックエンドへプロキシ）
+   - TypeScript + Next.js 14.2.35で実装（BFF として Java バックエンドへプロキシ）
    - Tailwind CSSによるモダンなUI
    - 2つの主要画面（役割分担を想定した訓練シミュレーション）：
      - **Controller（管制官役）**: レーダーを見ながら音声で指示を出す。自分の発出指示をメモとして入力・反映する。航空機の直接操作（API 送信）は行わない。
diff --git a/Backend/README.md b/Backend/README.md
index 0a06f2c..98fd535 100644
--- a/Backend/README.md
+++ b/Backend/README.md
@@ -354,7 +354,7 @@ jp.ac.tohoku.qse.takahashi.AtcSimulator/
 - **設計ドキュメント** (`docs/design/`): 機能の仕様・アーキテクチャを定義
 - **実装計画** (`spec/`): 設計に基づくタスク分解と進捗管理（各計画は `spec/{feature}/spec.md`）
 
-**完了済み**: [backend-redesign](../spec/backend-redesign/spec.md)（クリーンアーキテクチャ再設計、Phase 1〜7 完了）。新機能の実装時は [spec/](../spec/) を参照。
+**完了済み**: [backend-redesign](../spec/20260308-backend-redesign/spec.md)（クリーンアーキテクチャ再設計、Phase 1〜7 完了）。新機能の実装時は [spec/](../spec/) を参照。
 
 ## 主要コンポーネント
 
diff --git a/Frontend/README.md b/Frontend/README.md
index 26b1176..87038d3 100644
--- a/Frontend/README.md
+++ b/Frontend/README.md
@@ -2,7 +2,7 @@
 
 ## 概要
 
-オモテノスは、ATCレーダーシミュレーションシステム「Horus」のフロントエンドコンポーネントです。Next.js 14.2.15とTypeScriptを使用して実装されており、航空管制レーダーとして洗練された UI とリアルタイムな航空機情報の表示を提供します。
+オモテノスは、ATCレーダーシミュレーションシステム「Horus」のフロントエンドコンポーネントです。Next.js 14.2.35とTypeScriptを使用して実装されており、航空管制レーダーとして洗練された UI とリアルタイムな航空機情報の表示を提供します。
 
 ### 想定ワークフロー（訓練シミュレーション）
 
@@ -18,7 +18,7 @@
 
 ## 技術スタック
 
-- **フレームワーク**: Next.js 14.2.15
+- **フレームワーク**: Next.js 14.2.35
 - **言語**: TypeScript (strict mode + 追加フラグ有効化)
 - **スタイリング**: Tailwind CSS with ATC Theme（Industrial / Utilitarian）
 - **状態管理**: React Context API
````

