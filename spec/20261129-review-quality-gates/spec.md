# レビュー品質ゲート（変更行の変異テスト・PR 自己点検・表示丸めの lint）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **リポジトリ配置**: `spec/20261129-review-quality-gates/spec.md`
- **前提 main**: `e89fb8d`（#154 マージ後）。#155 がマージ済みなら、その上に載せる
- **API / シミュレーション**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空であること（例外は §影響範囲 の `pairId.ts`。TCPA 表示はピンしたケースと多数値サンプルで旧 `toFixed(0)` と同じ文字列を返すこと）

## 概要

#147〜#155 の 9 PR のうち、1 回目のレビューに通ったのは 3 件（33 %）だった。不合格 11 回のうち 6 回は、ロジックが正しいのに「振る舞いを戻してもテストが落ちない」ことが原因だった。テストが helper しか見ていない、比べる 2 値が一致するフィクスチャ、境界に当たっていない境界テスト、別の確定経路が未検証、といった形である。本スライスでは、この種の見落としをレビュー前に機械的に見つけるため、次の 5 つを入れる。

- Frontend の**変更行だけ**を対象にした変異テスト（Stryker）
- エージェント向けの常時ルールと PR 作成前チェックリスト
- PR 本文の必須セクションと、その有無を見る軽量チェック
- `toFixed(0)` を禁じる ESLint ルール
- 「触っていない欄は何も確定しない」を書くためのテスト helper

## 背景・課題

### 現状（main `e89fb8d`）

- CI（`.github/workflows/ci.yml`）は Detect / Backend / Frontend / Docker Compose の 4 ジョブ。PR #154 の実測は Frontend 122 s（`npm ci` 59 s、jest 8 s、build 28 s）、Backend 47 s、Docker 117 s。
- `AGENTS.md` の PR 前チェックリストには、テストが製品コードを import すること、skip / only の禁止、README の同時更新がある。テストが「変更を戻すと落ちるか」は求めていない。
- `.cursor/rules/project_wide.mdc` は README 同期の規則だけを持つ。
- `.github/PULL_REQUEST_TEMPLATE.md` は概要・変更種別・テストのチェックボックスだけを持つ。
- 変異テストは、レビュー担当が PR ごとに手作業で 20〜30 件流している（`pr15x-mutations.txt`）。リポジトリにはない。
- `Frontend/utility/display/formatWholeNumber.ts` が表示用の整数化を一元化している（#154）。一方 `utility/conflict/pairId.ts` の TCPA には `toFixed(0)` が残る。

### 課題（Problem Statement）

- 1 回目のレビュー不合格の主因は、テストが振る舞いを固定していないこと（11 回中 6 回）。レビュー担当の手作業の変異テストで初めて見つかり、修正に 1 往復かかる。マンデートの「同じ目標で 2 回失敗したら停止」にも近づく。
- 表示だけの変更が保存値や POST 値を変えた（#154）。拒否された値が別の確定経路から保存された（#155）。エージェントが欄の確定経路を列挙していない。
- 既存のアサーションを反転させて通した（#149）。失敗例を合格扱いにした（#147）。こうした変更が PR 本文から見えない。

### なぜ今か（Motivation）

直近 5 PR（#150〜#155）のうち 4 件が、同じ型の指摘で 1 回目に落ちた。修正 1 往復ごとに、レビュー 1 回とクラウドエージェント 1 回分の時間を失う。過去の PR に対する試行では、変更行の変異テストが 4 件すべてで、レビュー担当の指摘のうち少なくとも 1 件を検出した（数秒〜1 分）。費用は小さく、効果の根拠がある。

---

## 方針

### 決定方針（Decision）

1. **変更行の変異テスト（Frontend）**
   - `Frontend` に devDependency `@stryker-mutator/core@8.7.1` と `@stryker-mutator/jest-runner@8.7.1` を足す（Node 20 対応の最終系列。10.x は Node 22 以上が必要）。
   - `Frontend/scripts/mutation-changed.mjs` と `npm run test:mutation:changed [-- --base <ref>]` を足す。既定の base は `origin/main`。
   - 対象は、`git diff -U0 <base>...HEAD` で変わった行のうち、`components|utility|context|app` 配下の非テストの `.ts` / `.tsx`（`.d.ts` と `*.test.*` / `*.spec.*` は除く）。Stryker の `file:start-end` 指定で、変更行の範囲だけを変異させる。
   - 2 回に分けて実行する。
     - (a) **`utility/**`**: すべての mutator を使う。Survived または NoCoverage の変異が 1 件でもあれば**失敗**。
     - (b) **それ以外**（`components` 等）: `StringLiteral` を除外する。**報告のみ**（終了コード 0）。
   - どちらも未検出の変異を `file:line Mutator Status -> replacement` の形で出す。CI では `$GITHUB_STEP_SUMMARY` にも書く。
   - 等価変異は `// Stryker disable next-line <Mutator>: <理由>` で除外してよい。理由のない disable は禁止（ルールで明記）。
   - 設定: `coverageAnalysis: "perTest"`、`jest.enableFindRelatedTests: true`、`ignoreStatic: true`、`concurrency` は既定。`reports/` と `.stryker-tmp/` は `.gitignore` に入れ、Prettier / ESLint / tsc の対象から外す。
   - 試作品: `/workspace/horus-ops/qg-proto/stryker-changed.mjs`（この spec の外。実装の参考）。
2. **CI ジョブ `Frontend mutation (changed lines)`**
   - `pull_request` のときだけ、`run_frontend == 'true'` で動かす。
   - `actions/checkout` は `fetch-depth: 0`。base は `origin/${{ github.base_ref }}`。
   - 手順は `npm ci` → `npm run test:mutation:changed -- --base origin/${{ github.base_ref }}`。
   - Frontend ジョブと並列に動かす。`timeout-minutes: 10`。
   - 変更行がなければ 0 秒で成功する。
3. **エージェント向けルール**
   - `.cursor/rules/pr-quality-gates.mdc`（`alwaysApply: true`）を足す。
   - `AGENTS.md` の「PR 作成前のチェックリスト」に同じ要点 6 行と、mdc へのリンクを足す。重複は要点に留める。
   - ルールの中身（各 1〜3 行）:
     - R1 **反証可能性**: 変えた振る舞いごとに「戻すと落ちるテスト」を書き、PR 本文に「振る舞い → 戻し方 → 落ちるテスト名」の表を書く。
     - R2 **異なる値のフィクスチャ**: 2 つの値のどちらを使ったか・表示したかを確かめるテストでは、その 2 値が異なるフィクスチャを使い、前提として `expect(a).not.toBe(b)` / `assertNotEquals(a, b)` を置く（例: CPA と現在距離、元値と表示値）。
     - R3 **境界**: 境界を名乗るテストは、境界値ちょうど（許容誤差なし）と、その内外の 3 点で比較演算子（`<` / `<=`）を固定する。ちょうどが作れなければ、名前と説明から「ちょうど」を外す。
     - R4 **確定経路**: 変えた入力欄ごとに、値を確定・送信・保存しうる経路をすべて列挙する（blur、Enter、ボタン、別欄の blur、並べ替え、選択変更）。各経路に、正常値で保存されるテストと、拒否値で何も送られないテストを書く。
     - R5 **表示は送信値を変えない**: 表示だけの変更では、編集されていない欄の focus → blur で何も確定しないこと、別欄の編集で元の値がそのまま送られることをテストする（`test-utils/commit.ts`）。
     - R6 **範囲外・不変の固定**: spec の「変えない」「対象外」1 項目ごとに、それが変わると落ちるテストを 1 件書く（例: 開始高度 53 ft が保存される、手順外の機体はビット同一）。
     - R7 **既存テストを弱めない**: 既存アサーションの期待値を変える・消す・許容差を広げる・失敗例を除外する変更は、spec の該当行を引用して PR 本文の「既存テストの変更」に全件挙げる。spec に根拠がなければしない。spec が「触れない」とするファイル（サンプル等）は変更しない。
     - R8 **エラー表示の寿命**: エラー表示を足したら、欄の編集・対象の切替・成功で消えることをテストする。
     - R9 **文書は実装と実測だけ**: README と PR 本文の数値・挙動は、最終 head で実行したコマンドの出力から書く。「意図した」等の後付けの意味づけをしない。未実装を書かない。
     - R10 **自己申告に出力を添える**: PR 本文に、最終 head での `typecheck / lint / format:check / test / build / test:mutation:changed`（Backend 変更時は `spotlessCheck test`）の末尾出力を貼る。
4. **PR テンプレートと本文チェック**
   - `.github/PULL_REQUEST_TEMPLATE.md` に、次の見出しを足す。
     - `## 反証テスト`（R1 の表）
     - `## 確定経路`（R4 の表。該当なしなら「該当なし: 理由」）
     - `## 変異テスト（変更行）`（`test:mutation:changed` の要約と、未検出の各変異の扱い。テストを追加した／等価（理由）／既存・範囲外）
     - `## 既存テストの変更`（R7。なければ「なし」）
     - `## 触れないファイル`（spec が触れないとしたパスと、`git diff --stat` が空であることの貼り付け）
   - `.github/workflows/pr-body.yml` を足す。`pull_request` の `opened, edited, synchronize, reopened` で動く。PR 本文に上の 5 見出しがすべてあり、どの見出しの直下も空・テンプレートの HTML コメントだけ・`TODO`（表の TODO 行、コードブロック内の TODO を含む）でないことを確かめる。「該当なし:」は理由必須。チェック本体は `.github/scripts/check_pr_body.py` に切り出し、`--self-test` でローカル検証可能。本文は `github.event.pull_request.body` を環境変数経由で読む（スクリプトに直接埋め込まない）。
5. **ESLint: `toFixed(0)` の禁止**
   - `Frontend/.eslintrc.json` の非テストファイルに `no-restricted-syntax` を足す。
     - 対象: `CallExpression[callee.property.name='toFixed'][arguments.length=0]`
     - 対象: `CallExpression[callee.property.name='toFixed'][arguments.0.value=0]`
     - メッセージ: 「整数表示は `formatDisplayWholeNumber` を使う（`(-1.5).toFixed(0)` は `-2`、`(-0.4).toFixed(0)` は `-0`）」
   - `app/api/**` の既存 override とセレクタ配列を合わせる。override は後勝ちで上書きされるので、両方のセレクタを持たせる。
   - 既存の違反 1 件（`utility/conflict/pairId.ts` の TCPA `toFixed(0)`）は、`formatIntegerMatchingToFixed0` に置き換える（非有限はラベル側で `—`）。有限値: `|v|≥1e21` → `String(v)`、それ以外は `r=Math.round(|v|)` を `r≥2^53` なら `BigInt(r).toString()` それ以外は `String(r)`、`v<0` なら `-` を付ける。表示は変えない（ピンしたケースで旧 `toFixed(0)` と一致）。`Math.floor(|v|+0.5)` は `.5` 直下と `2^52` 以上の奇数で誤り、BigInt なしの `String(r)` は短い表記になる。`-0.4` → `"-0s"`、`-0.5` → `"-1s"`、`0.49999999999999994` → `"0s"`、`2^52+1` / `1e21` 等をテストで固定する。
6. **テスト helper**
   - `Frontend/test-utils/commit.ts` を足す。tsconfig と ESLint の対象に含め、Jest のテスト探索からは外す。
     - `blurUntouched(input: HTMLElement)`: user-event で focus → blur だけを行う
     - `expectNothingCommitted(...spies: jest.Mock[])`: どの spy も呼ばれていない
   - 使用例として、既存の `AircraftRouteEditor.test.tsx` と `InitialPositionEditor.test.tsx` の「未編集の blur で保存しない」テスト（#154 で追加済み）を helper に置き換える。テストの意味は変えない。

### 検討した他案（Alternatives Considered）

- **案 A: 変更行の変異をすべてブロッキングにする**。採用しなかった理由: マージ品質だった #154 r2 でも 12 件、#155 r2 で 38 件の未検出変異が components に残る（JSX の条件、エラー段落の `&&`、等価変異）。毎 PR で disable コメントを大量に書かせることになり、2 回失敗の停止条件に触れやすい。純粋ロジックの `utility/**` は 0〜1 件で、残ったものは実際の穴だった。そこでここだけブロッキングにする。5 PR 分の実績を見て components の扱いを再判断する。
- **案 B: Backend に PIT（変更クラス限定）**。採用しなかった理由: `ConflictDetector` 1 クラスで 225 変異・63 s、テスト強度 50 %。生存の大半は測地・リスク計算の MathMutator と境界変異で、等価か、シミュレータの精度では無意味である。行単位の絞り込みは標準にない。#147 以降の Backend の指摘のうち PIT で捕まる形は #153 r3 の境界 1 件だけで、CPA 値の差し替え（R2）は PIT の変異にない。R2 / R3 のルールで代替する。
- **案 C: `components/**` で `Math.round` を禁止し、表示用と送信用の helper に分ける**。採用しなかった理由: 既存 6 か所の書き換えが要る。表示値が確定経路へ流れる #154 型の不具合は、関数名では検出できない。R5 のテストで扱う。
- **案 D: JSX で生の `{x.altitude}` 表示を禁じるセレクタ**。採用しなかった理由: #154 後は該当 0 件。`value={…}` やテンプレート文字列で誤検出・見逃しが多い。
- **案 D2: ゴールデン（195 sweep と標準サンプル 2400 s リプレイ）のスナップショットテスト**。採用しなかった理由（今回は）: 決定的なハーネスと更新手順の設計が要り、別 spec に値する。Backend の範囲外漏れ（#147 r3、#149）には有効なので、次の候補にする。
- **案 E: pre-push で変異テストを実行する**。採用しなかった理由: push ごとに最大 1 分以上かかる。エージェントには自己点検で明示的に実行させ、CI で担保する。

### トレードオフ（Trade-offs）

- **メリット**: レビュー担当が手作業で見つけていた「戻してもテストが落ちない」型を、PR 作成前と CI で機械的に出せる。PR 本文から、既存テストの変更・確定経路・触れないファイルがレビュー前に見える。
- **デメリット / 受容する制約**:
  - devDependency が 2 つ増える（`npm ci` +数秒）。
  - CI の実行時間が延びる。PR の待ち時間は最大で約 +1 分、ランナー時間は +2〜3 分。
  - components の未検出変異は報告のみで、扱いは PR 本文の申告とレビューに依存する。
  - 変異テストは、追加されたコード（拒否の追加）や値の差し替えを検出しない。そこは R2 / R4 / R6 で補う。
  - 本文チェックは見出しの有無しか見ず、内容の正しさは見ない。

---

## 完了条件（Success Criteria）

- [ ] `cd Frontend && npm run test:mutation:changed -- --base origin/main` が、変更行がない main では「no changed production lines」を出し、終了コード 0 で終わる。
- [ ] 過去 PR での再現。ワークツリーで `78d6d74`（#155 r1）を出し、`--base e89fb8d` で実行すると、出力に `components/flight-plan-setup/AircraftRouteEditor.tsx` の 156〜171 行の未検出変異が含まれる。`35756cb`（#150 r1）を `--base 7485137` で実行すると、`components/positionDataLostBanner.tsx` と `components/radarCanvas.tsx` の NoCoverage が含まれる。どちらも、報告のみのため終了コードは 0。結果を PR 本文に貼る。
- [ ] ブロッキングの確認。使い捨てブランチで、`utility/**` の非テストファイルにテストのない分岐を 1 つ足して push する。`Frontend mutation (changed lines)` が失敗し、要約にその `file:line` が出る。その分岐を消すと成功する。両方の run の URL を PR 本文に貼る。使い捨てブランチは PR にせず、消す。
- [ ] 理由のない `// Stryker disable` を検出する。理由のないものがあれば、スクリプトが失敗する。テストかスクリプトの自己テストで確かめる。
- [ ] 本 PR 自身の実行時間を CI で記録する。`Frontend mutation (changed lines)` のジョブ時間を PR 本文に書き、10 分以内であること。目安は 3 分以内。全体の待ち時間（最初のジョブの開始から最後のジョブの終了まで）が、main の直近 run（約 2 分 15 秒）に比べて +2 分以内であること。
- [ ] `.cursor/rules/pr-quality-gates.mdc` が `alwaysApply: true` で R1〜R10 を持ち、`AGENTS.md` から辿れる。
- [ ] `.github/PULL_REQUEST_TEMPLATE.md` に 5 つの見出しがある。`pr-body.yml` / `check_pr_body.py` は、見出し欠落、テンプレートのまま（表の TODO 行・コードブロック内 TODO・「該当なし」に理由なし）で失敗し、すべて埋めた本文で成功する。5 セクションそれぞれのテンプレート失敗を `--self-test` で固定する。両方の run を PR 本文に記録する。本 PR の本文は、5 見出しをすべて埋めて合格する。
- [ ] `npm run lint` で、`x.toFixed(0)` と `x.toFixed()` が非テストファイルではエラーになる（一時ファイルで確かめ、出力を貼る）。テストファイルと `toFixed(1)` はエラーにならない。`app/api/**` の既存 2 種のセレクタも引き続きエラーになる（一時ファイルで確かめる）。
- [ ] `pairId.ts` の TCPA はピンしたケースと多数値サンプルで旧 `toFixed(0)` と同じ文字列を返す。147.4 → `147s`、非有限 → `—`、-0.4 → `-0s`、-0.5 → `-1s`、`.5` 直下 → `0s`/`-0s`、`2^52+1` / `≥2^53` / `±1e21` 等が `pairId.test.ts` で固定される。`Math.floor(|v|+0.5)` や BigInt なしの `Math.round` 版に戻すとピンが落ちる。
- [ ] `Frontend/test-utils/commit.ts` がある。#154 の未編集 blur テスト 2 件がこれを使っている。`blurUntouched` を no-op にしても、`expectNothingCommitted` を空にしても、helper 専用テストが落ちる（commit-on-blur のデモコンポーネントと throw 断言）。
- [ ] Frontend の typecheck / lint / format:check / tailwind:check / test / build がすべて合格する。Backend の `spotlessCheck test` も合格する（Backend は無変更）。CI 4 ジョブと新しい 2 ジョブがすべて合格する。
- [ ] `git diff main --stat -- Backend/src/main Frontend/app/api Frontend/data aip` が空である。
- [ ] ルート README と `Frontend/README.md` に、`npm run test:mutation:changed` の使い方、`utility/**` はブロッキングで他は報告のみであること、PR 本文の必須見出しを書く。実装したことだけを書く。`spec/spec.md` の一覧に本 spec を足し、Status を Done にする。

---

## 影響範囲

- **Frontend/package.json, package-lock.json**: devDependencies 2 つと script `test:mutation:changed`
- **Frontend/scripts/mutation-changed.mjs**: 新規
- **Frontend/.gitignore, .prettierignore, tsconfig.json, .eslintrc.json**: 生成物の除外。`toFixed(0)` の禁止。`test-utils` を対象に含める
- **Frontend/utility/conflict/pairId.ts / pairId.test.ts**: TCPA の整数表示を共通 formatter に移し、負値の表示を固定する
- **Frontend/test-utils/commit.ts**: 新規。既存テスト 2 件を置き換える
- **.github/workflows/ci.yml**: `frontend-mutation` ジョブ
- **.github/workflows/pr-body.yml**: 新規
- **.github/PULL_REQUEST_TEMPLATE.md**: 見出し 5 つ
- **.cursor/rules/pr-quality-gates.mdc**: 新規
- **AGENTS.md**: チェックリストの要点とリンク
- **README.md, Frontend/README.md, spec/spec.md**: 文書

### 実装計画

1. Phase 1: スクリプトと npm script。過去 PR 2 件で再現を確かめる。
2. Phase 2: CI ジョブと PR 本文チェック。使い捨てブランチでブロッキングを確かめる。
3. Phase 3: ESLint ルールと `pairId.ts` の置き換え。helper と既存テストの置き換え。
4. Phase 4: ルール・AGENTS.md・テンプレート・README・spec の状態更新。

## 範囲外

- Backend の変異テスト（PIT）。ゴールデン（sweep / リプレイ）のスナップショットテスト。どちらも別 spec の候補
- components の変異の扱いをブロッキングにすること（5 PR 分の報告を見て再判断する）
- 既存コードの未検出変異をこの PR で潰すこと（変更行だけが対象。既存の穴は扱わない）
- pre-commit / pre-push フックの変更

## 検証

- 完了条件の各項目を、出力の貼り付けか CI の run URL で PR 本文に示す。
- レビュー担当は、過去 PR での再現（#155 r1、#150 r1）を自分のワークツリーでもう一度実行し、出力が一致することを確かめる。

## 未解決事項

- components の報告のみの変異が多い PR で、PR 本文の申告がどれだけ実用的か。5 PR 後に件数と所要時間を見て、ブロッキング範囲（例: `components/**` の `ConditionalExpression` / `EqualityOperator` だけ）を広げるか決める。
- `utility/**` のブロッキングで CI が落ちたとき、マンデートの「テスト失敗」に数えるか（PdM の判断事項。推奨は数える）。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [AGENTS.md](../../AGENTS.md)
- [spec/20261129-display-value-consistency/spec.md](../20261129-display-value-consistency/spec.md)
- [spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)
- Stryker: https://stryker-mutator.io/docs/stryker-js/configuration/ （`mutate` の行範囲指定、disable コメント）
