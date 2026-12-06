# Controller 右パネルの設定が指示メモに重ならないようにする

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [Frontend/app/controller/page.tsx](../../Frontend/app/controller/page.tsx)、[Frontend/app/operator/page.tsx](../../Frontend/app/operator/page.tsx)、[spec/20261130-instruction-draft-sync-tests/spec.md](../20261130-instruction-draft-sync-tests/spec.md)
- **リポジトリ配置**: `spec/20261206-controller-settings-overlap/spec.md`
- **前提 main**: `cb39c3e`（#159 指示入力の拒否ドラフト同期 マージ後）。下記行番号はこの commit のもの。
- **API**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空。検証は Frontend のレイアウト（と README / spec 索引）のみ。

## 概要

研究者が `./scripts/dev-up.sh` のあと「START WITH SAMPLE」で Controller に入り、到着機を選ぶと、右パネル下部の **ROUTE DISPLAY SETTINGS / レーダー表示 / データブロック** が Instruction memo の Altitude・Speed・Heading・RECORD に重なる。設定の文字が入力欄の上に見え、欄をクリックしづらい。原因は、Controller 右パネルが `justify-between` で設定一式を画面下端に固定する一方、選択機のフライトプランとメモが上段からはみ出しても、そのはみ出しを切らずに設定の下へ描画していることである。本スライスは、**設定がメモの入力欄や RECORD を覆わない**ように右パネルの流れを直す。API・指示の検証規則・レーダー描画は変えない。1 PR。

## 背景・課題

### 現状（main `cb39c3e`、コードと画面で確認）

初期セットアップはすでに短い。ルート README・Frontend README・Backend README はいずれも次を推奨している。

```bash
git clone https://github.com/HorusATC/Horus.git
cd Horus
./scripts/dev-up.sh
```

スクリプト（実行ビット付き）は Java 21 を解決し、`Frontend/.env.local` が無ければ `.env.sample` から作り、必要なら `npm ci` し、ポート 8080 / 3333 の競合を拒否し、両方が応答してから URL を出す。トップで「START WITH SAMPLE」を押すと、到着サンプル 5 機が Controller レーダーに載る。ここまでの手順そのものに、今切るべき大きな摩擦は残っていない（Windows 用シェルは [20261122-local-quickstart](../20261122-local-quickstart/spec.md) で Docker / WSL 案内に閉じた）。

残る第一シナリオの摩擦は、**機を選んだあとの Controller 右パネル**にある。

`Frontend/app/controller/page.tsx` の右カラム（`:50–68`）は次の構造である。

- 外側: `flex flex-col justify-between`、`h-full overflow-y-auto`
- 上段（`:56–61`）: `flex-1 min-h-0` の中にコールサイン、STCA ペア、フライトプラン、`InstructionMemo`
- 下段 `#settingArea`（`:62–68`）: `ROUTE DISPLAY SETTINGS`、`レーダー表示`、`データブロック`

機体未選択では上段が短く、設定は画面下に分かれて見える（1440×900 の setup-walk でも重なりは起きない）。STAR を持つ到着機（例: 既定サンプルの JAL505）を選ぶと、フライトプランとメモが長くなり、上段の中身が `#settingArea` の領域へはみ出す。下段は `justify-between` でビューポート下端に残るため、設定ヘッダの文字が Altitude / Speed / Heading の上に重なる。#158 のレビュー画面（1500×950、PR / main とも）で再現済み。Operator の右パネル（`Frontend/app/operator/page.tsx` `:52–80`）は `justify-between` を使わず、設定を同じスクロール列の末尾に置いている。

### 課題（Problem Statement）

- 第一シナリオで機を選んだあと、管制官がメモを記録する欄が設定パネルに覆われる。
- 重なりは ROUTE DISPLAY SETTINGS に限らず、下にドッキングした 3 パネル全部が対象である。
- Jest / jsdom は要素の幾何を計算しない。構造の契約をテストで固定し、重ならないことは実ブラウザで測る必要がある。

### なぜ今か（Motivation）

所有者の優先 1 は、研究者が初期セットアップから最初のシナリオまで少ない手順で到達できることである。起動手順は既に 3 ステップまで短くなっている。その直後の「機を選んで指示を書く」が、1500×950 のような通常のデスクトップ幅でも壊れている。修正は Frontend の右パネル配置に閉じ、1 人のクラウドエージェントがテストとビルド、ブラウザ確認まで完了できる。入力規則の拡張（巡航・GO AROUND / DEPART の文字列規則、IAS 1–600）や速度ポーリングのタイムアウトより、今の第一セッションに効く。

---

## 方針

### 決定方針（Decision）

1. **Controller 右パネルを 1 本の縦スクロールにする。** `justify-between` で設定をビューポート下端へ固定しない。コールサイン、STCA ペア、フライトプラン、Instruction memo、`#settingArea` を同じカラムの文書順に置く。パネル全体（既存の `overflow-y-auto`）だけが縦スクロールする。
2. **空きがあるときだけ設定を下へ寄せてよい。** 機体未選択のように上段が短いときは、`#settingArea` に `mt-auto`（または同等）を付けて下端へ寄せてよい。中身がパネル高さを超えるときは、その余白は 0 になり、設定はメモの**下**に続き、パネルをスクロールすれば両方に届く。上段を `flex-1` の箱に閉じ、はみ出しを設定の上へ描画してはならない。
3. **Operator は変えない。** 既に同じ列の末尾に設定があり、本不具合の対象外である。`git diff origin/main -- Frontend/app/operator/page.tsx` は空。
4. **振る舞いの中身は変えない。** メモの検証・矢印キー・Current state / Refresh、設定チェックボックスの意味、レーダー描画、API、サンプル JSON は触らない。
5. **右パネルをテストしやすい部品に切り出してよい。** ページファイルのままではテストしにくい場合、配置だけを `ControllerSidePanel`（名前は実装に任せる）へ移してよい。見た目と役割は今と同じでなければならない。

採用する配置の要点（クラス名そのものは実装に任せる）:

| 条件 | 期待 |
|---|---|
| 機体未選択、パネル高さに余裕 | 設定は右パネルの下の方にあってよい。メモのプレースホルダ文は覆われない |
| 既定サンプル機を選択、設定は折りたたみ | Altitude / Speed / Heading / RECORD は設定に覆われない。画面内に収まらないときは右パネルをスクロールして欄へ届く |
| 上記に加え ROUTE DISPLAY SETTINGS を展開 | チェックボックスはメモ欄の上に描画されない。必要ならパネルをスクロールする |

### 検討した他案（Alternatives Considered）

- **案 A: 上段だけを `overflow-y-auto`、設定は下端に固定（分割スクロール）**: 設定は常に見える。上段の overflow を間違えると今と同じ重なりが残る。本スライスは Operator と同じ 1 本スクロールを採り、実装とテストを単純にする。分割は後続でよい。
- **案 B: 設定をモーダルや別タブへ移す**: 第一セッションの操作が増える。却下。
- **案 C: メモを短くする、またはフライトプランを折りたたむ**: 必要な情報を隠すことになり、重なりの原因（下端固定）を残す。却下。
- **案 D: 巡航・GO AROUND / DEPART の文字列規則や速度ポーリングのタイムアウトを先にする**: 前者は #158 の後続として価値があるが、第一シナリオの到達直後には出ない。後者はハング時の衛生で、位置途絶バナーは既にある。本不具合より劣後する。
- **案 E: Playwright など新しい E2E 枠を導入して重なりを px で測る**: 本リポジトリに E2E ランナーは無い。枠の導入は本スライスを肥大させる。構造契約は Jest、重ならないことはブラウザ確認で固定する。

### トレードオフ（Trade-offs）

- **メリット**: 第一シナリオでメモが使える。Operator と同じ配置規則になり、再発しにくい。API を変えない。
- **デメリット / 受容する制約**: 機を選んだとき、設定を触るには右パネルを下へスクロールすることがある（いまは「重なったまま見える」）。機体未選択時の下寄せは維持してよい。Jest だけではピクセル重なりを証明できないので、ブラウザ証拠が完了条件に入る。

---

## 完了条件（Success Criteria）

1. **重ならない。** Controller で既定到着サンプルを開始し、STAR を持つ機（JAL505 でよい）を選んだとき、右パネルの `#settingArea`（ROUTE DISPLAY SETTINGS / レーダー表示 / データブロック）は、Instruction memo の Altitude / Speed / Heading / RECORD の上に描画されない。設定が折りたたんであるときも、ROUTE DISPLAY SETTINGS を展開したときも同じ。画面に全部が収まらないときは、右パネルのスクロールだけで各欄と設定の両方に届き、重ねて描かない。
2. **操作できる。** 上記の状態で、Altitude / Speed / Heading にフォーカスして入力でき、有効な整数を RECORD すると、これまでどおり `POST /api/aircraft/{callsign}/atc-clearance` が飛ぶ。設定のチェックボックスも、スクロールしてからオン/オフできる。
3. **未選択時も潰さない。** 機を選んでいないとき、メモの「Select aircraft…」案内は設定に覆われない。パネル高さに余裕があれば、設定を下へ寄せてよい。
4. **構造テスト。** 右パネルの配置を固定する Jest テストがある。少なくとも次をピンする。（a）パネルのルートに `justify-between` が無い。（b）`#settingArea` は Instruction memo の**後きょうだい**（またはメモを含む同じスクロール列の後方）であり、メモを含む上段ボックスの外へ絶対配置されていない。（c）`justify-between` を戻す、または `#settingArea` をメモより前へ移すと、そのテストが失敗する。jsdom で幾何を断言しない。
5. **触れないもの。** Operator ページ、メモの検証・矢印キー・同期、設定項目の意味、レーダー、API、サンプルは変えない。PR に `git diff --stat origin/main -- Frontend/app/operator/page.tsx Backend/src/main Frontend/app/api Frontend/data aip` が空であることの出力を貼る。
6. **README / 索引。** Frontend README の Instruction memo 節（または Controller 右パネルの説明）に、設定はメモの下に続き、右パネルをスクロールすれば両方使えること、メモの上には重ならないことを書く。未実装を書かない。ルート README のクイックスタート（clone → `dev-up.sh` → START WITH SAMPLE）は、起動手順を増やさない。`spec/spec.md` の変更履歴に本 spec を 1 行足す。
7. **ブラウザ。** 完了条件 1–3 を実ブラウザで確認する。ビューポートは少なくとも **1500×950**（#158 で重なりを撮ったサイズ）と **1440×900**。選択機あり・設定折りたたみ、選択機あり・ROUTE DISPLAY SETTINGS 展開、機体未選択の 3 状態を撮る。RECORD したときはリクエスト（または記録された値）を PR 本文に貼る。「手動で動作確認した」は、この証拠があるときだけチェックする。
8. **品質ゲート。** `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`。変更があれば `npm run test:mutation:changed -- --base origin/main`（`utility/**` を触らなければ N/A でよいが、切り出した配置ヘルパが `utility/**` に入るなら 0 unkilled）。`--no-verify` は使わない。PR 本文は必須セクションを満たす。

---

## 影響範囲

- **変えるもの**: `Frontend/app/controller/page.tsx`（右パネル配置）。必要なら配置専用の部品と、そのテスト。Frontend README。`spec/20261206-controller-settings-overlap/spec.md` と `spec/spec.md` の変更履歴。
- **変えないもの**: Operator ページ、`instructionMemo.tsx` の入力ロジック、設定コンポーネントの項目と保存、レーダーキャンバス、Backend、BFF、サンプル、起動スクリプト。

---

## 実装計画

### Phase 1

1. Controller 右パネルから `justify-between` を外し、メモと `#settingArea` を同じ縦スクロール列にする。短いときは `mt-auto`（または同等）で設定を下寄せしてよい。
2. 完了条件 4 の構造テストを書く。`justify-between` を戻す／設定とメモの順を入れ替えると落ちることを、直す前に一度確かめる。
3. Frontend README と `spec/spec.md` を、実装した配置に合わせて更新する。
4. 1500×950 と 1440×900 でブラウザ確認し、スクリーンショットと RECORD の結果を PR 本文に貼る。
5. Frontend の typecheck / lint / format / tailwind / test / build を最終ヘッドで実行し、末尾を PR 本文に貼る。

自己チェック 1–23 のうち、本スライスで特に守るもの:

- 1 / 19: `justify-between` を戻す、設定をメモの前へ移す、と新しい overflow ガードを外す（入れた場合）のそれぞれで、新しいテストが落ちること。
- 6: Operator・API・サンプルの diff が空であること、およびそのピン。
- 7: 既存テストの期待値を、レイアウト以外の理由で緩めない。
- 10 / 13 / 15: README と PR の「重ならない」は、撮った画面と RECORD 結果だけを根拠にする。未確認の「同等」を書かない。
- 17: ウィキノートは Agent Store のみ。リポジトリと PR には入れない。

適用外は PR 本文に `N/A: <理由>` と書く（入力の確定経路、type=number、矢印キー、新しいエラー寿命、表示丸めなどは対象外）。

---

## 検証

- [x] 完了条件 4 の構造テスト。`justify-between` を戻すと失敗する
- [x] Frontend の typecheck / lint / format:check / tailwind:check / test / build
- [x] 必要なら `test:mutation:changed`（1 mutant killed / utility N/A）
- [x] ブラウザ: 1500×950 と 1440×900 で、選択機・設定折りたたみ / 展開、未選択。RECORD の結果を本文に貼る
- [x] `git diff --stat origin/main` で、触れないパスが空

---

## 未解決事項（Unresolved Questions）

なし（採用案は上のとおり）。再検討候補（本 PR の範囲外）:

- 短い画面でメモ入力欄までスクロールが要る件は [20261206-controller-memo-visible](../20261206-controller-memo-visible/spec.md) へ
- 長いフライトプランのとき、設定を常に見えるようにする分割スクロール
- 巡航・GO AROUND / DEPART への同じ文字列規則、パイロット IAS の 1–600、速度ポーリングのタイムアウト、検出器と API の間隔一致テストと WAKE 再現シナリオ、MSAW の半径 / MSA 未満許可解除テスト、STAR 旋回と 2 NM TOD バイアス、#159 の初回 fetch 途中切替テストと T-M5b 追記

---

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [README.md](../../README.md)
- [Frontend/README.md](../../Frontend/README.md)
- [spec/20261122-local-quickstart/spec.md](../20261122-local-quickstart/spec.md)
- [spec/20261130-instruction-draft-sync-tests/spec.md](../20261130-instruction-draft-sync-tests/spec.md)
- 再現の参照: `#158` レビューの Controller メモ画面（1500×950、設定ヘッダが Altitude / Speed / Heading に重なる）、`Frontend/app/controller/page.tsx` `:50–68`（main `cb39c3e`）
