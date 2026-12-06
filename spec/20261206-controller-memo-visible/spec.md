# 短い画面でも Instruction memo の入力欄がスクロールなしで見えるようにする

## メタデータ

- **Status**: Implemented
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261206-controller-settings-overlap/spec.md](../20261206-controller-settings-overlap/spec.md)、[Frontend/components/controllerSidePanel.tsx](../../Frontend/components/controllerSidePanel.tsx)、[Frontend/components/instructionMemo.tsx](../../Frontend/components/instructionMemo.tsx)、[Frontend/components/flightPlanDisplay.tsx](../../Frontend/components/flightPlanDisplay.tsx)
- **リポジトリ配置**: `spec/20261206-controller-memo-visible/spec.md`
- **前提 main**: `d1c64c9`（#160 Controller 右パネルの重なり解消 マージ後）。下記行番号はこの commit のもの。
- **API**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空。**#161（MSAW 境界テスト、並行レビュー中）が触るファイルは変更禁止**（`MsawDetector`、`InitialClimbGeometry`、その他 `Backend/src/**/msaw/**` および MSAW のテスト／カタログ）。検証は Frontend の Controller 右パネル配置と、それに伴う README / 既存テストの更新のみ。

## 概要

#160 は、設定パネルが Instruction memo の入力欄に重ならないよう、Controller 右パネルを 1 本の縦スクロールにした。その結果、既定到着サンプルの機（例: JAL505 の STAR 経路）を選ぶと、**1280×720 ではメモの入力欄そのものが折りたたみ線の下にあり、パネルをスクロールしないと Altitude / Speed / Heading / RECORD が見えない**。1440×900 では Heading が欠け、1500×950 でも RECORD が約 7 px 下に出る。研究者が `./scripts/dev-up.sh` と「START WITH SAMPLE」のあと機を選んでも、短い画面では指示を書けない。本スライスは、**設定が折りたたんであるとき、上記 3 サイズで入力欄と RECORD が右パネルをスクロールせずにすべて見える**ようにする。#160 の「設定はメモに重ならない」契約は維持する。あわせて #160 レビューで後回しにした構造テスト 2 件を入れる。API・メモの検証規則・Operator・MSAW は変えない。1 PR。

## 背景・課題

### 現状（main `d1c64c9`、コードと #160 のブラウザ確認で確認）

`Frontend/components/controllerSidePanel.tsx` は `flex flex-col` の 1 本スクロールで、`justify-between` は無い。上段（コールサイン、STCA ペア、`FlightPlanDisplay`、`InstructionMemo`）のあと、`#settingArea`（`:29`、`mt-auto pt-4`）が続く。重なりは解消済み（1500×950 / 1440×900 / 1280×720 で確認）。

高さの内訳（#160 r1、PR ヘッド `051df91`、設定は折りたたみ、JAL505 選択）:

| ビューポート | 観測 |
|---|---|
| 1280×720 | フライトプラン（9 フィックス）とメモの説明・Current state までが見え、Altitude 以降は折りたたみ線の下。パネルをスクロールするまで入力できない（`pr160-r1-pr-1280x720-selected-collapsed.png`） |
| 1440×900 | Altitude / Speed は見える。Heading は途切れ、RECORD は下（`pr160-r1-pr-1440x900-selected-collapsed.png`） |
| 1500×950 | RECORD の上端が折りたたみ線の約 7 px 下（#160 findings） |

主な占有:

- `FlightPlanDisplay`（`:90–137`）は経路リストに既に `max-h-40 overflow-y-auto`（`:109`、10 rem）がある。それでも見出し・空港・Current・余白と合わせて、短い画面では大きい。
- `instructionMemo.tsx` `:241–248` の説明文が 6 行以上ある（RECORD の意味、0 で軸を省略、整数のみ、など）。`:250–266` の Current state もある。
- パネルとカードの `p-4`、上段の `space-y-4`。

概算（1280×720、パネル内側おおよそ 688 px）: コールサインと STCA、フライトプラン（`max-h-40` 込み）、メモ見出し、長い説明、Current state、3 欄、RECORD を足すと約 800 px を超え、説明を短くするだけでは 1280×720 には足りない。

#160 の構造テスト（`controllerSidePanel.test.tsx`）は、切り出した部品だけをマウントする。次の 2 つはレビューで後回しになった（製品の不具合ではない）:

- `:72–74` は `#settingArea` の **インライン** `style.position` だけを見ている。Tailwind の `absolute` / `fixed` を className に足しても落ちない（手作業変異 M4）。
- `Frontend/app/controller/page.tsx` `:43` が `<ControllerSidePanel />` を描いていることを、Jest は見ていない（M7）。

### 課題（Problem Statement）

- 第一シナリオで機を選んだあと、短い画面ではメモ欄に届くためにスクロールが要る。#160 はこれを許容していたが、優先 1（初期セットアップから最初のシナリオまで）の残摩擦である。
- 説明を短くするだけでは 1280×720 に足りない。フライトプラン側でも高さを譲る必要がある。
- 設定を絶対配置で「常に見せる」と、#160 の重なりが再発する。

### なぜ今か（Motivation）

起動手順はすでに 3 ステップで足りる。#160 の直後に残ったのは、機を選んで指示を書く欄が短い画面で見えないことである。IAS の 1–600、巡航・GO AROUND / DEPART の文字列規則、速度ポーリングのタイムアウトも利用者に見えるが、第一セッションの Controller メモほど頻度は高くない。#159 の残り（初回 fetch 途中の切替テストなど）はテストと文書だけである。本スライスは Frontend の右パネルに閉じ、#161 の MSAW ファイルと重ならない。

---

## 方針

### 決定方針（Decision）

1. **スクロールなしで入力欄を見せる。** 既定到着サンプルを開始し、STAR を持つ機（JAL505 に限らず STCA ペアがある機も含む）を選び、設定 3 枚が折りたたんであるとき、ビューポート **1280×720・1440×900・1500×950** で、Altitude / Speed / Heading / RECORD の境界矩形が、右パネルの**見えている領域の内側**にすべて入る。右パネルを縦スクロールしてはならない。
2. **高さを譲る組み合わせにする。** 説明文を短くするだけは不可。少なくとも次を組み合わせる。
   - **説明文**: 常時表示は短い行（または `<details>` の要約）に限る。0 で軸を省略する、整数のみ、などの詳細は折りたたみの中か README に残す。常時表示を消してよいが、ルール自体は Frontend README の Instruction memo 節からなくさない。
   - **フライトプラン**: 現在フィックス（`Current:`）はカード内に見えるままにする。残りのフィックス一覧は、既存の内部スクロールを**今の `max-h-40`（10 rem）より高くしない**。短いパネルではさらに高さを譲る（より低い `max-height`、またはメモ欄を残すための `min-h-0` + 伸縮）。全フィックスは、その内部スクロール（または同等の展開）で届くこと。一覧を削除してはならない。
   - **STCA ペアパネル**: ペアが 2 組以上でも短い画面で RECORD が隠れないよう、一覧だけに高さ上限と内部スクロールを付ける。件数見出しは `Current:` と同じくスクロール箱の外（上）に置き、一覧をスクロールしても常に見えること。
   - 余白の縮小はしてもよい。Current state と Refresh は残す（#159 の操作のため）。
3. **#160 の非重なり契約を維持する。** パネル根に `justify-between` を戻さない。`#settingArea` はメモの後きょうだいで、同じスクロール列に置く。`#settingArea` に `absolute` / `fixed`（className およびインライン）を付けない。設定はメモ欄の上に描画されない。機体未選択で高さに余白があれば、`mt-auto` で設定を下寄せしてよい。
4. **設定を展開したとき。** 1440×900 と 1500×950 では、ROUTE DISPLAY SETTINGS を展開しても入力欄と RECORD は見えたまま（フライトプランの一覧が高さを譲る）。1280×720 で展開設定まで全部が入らないときは、右パネルのスクロールを許す。ただし設定が入力欄を覆ってはならない。
5. **#160 のテストを足す。**
   - `#settingArea` の `className` が `\babsolute\b` / `\bfixed\b` を含まないこと（インラインの `position` もこれまでどおり禁止）。`absolute bottom-0` を className に足すと失敗する。
   - `ControllerPage` が `ControllerSidePanel` を描くテスト。Provider やレーダーのモックは可。`page.tsx` から `<ControllerSidePanel />` を外し、インラインの `justify-between` パネルに戻すと失敗する。
6. **触らないもの。** メモの整数・100 ft・矢印キー・Current state の切替／キャンセル、設定項目の意味、Operator、レーダー、API、サンプル、Backend（とくに MSAW）。

実装のクラス名や、説明を `<details>` にするか短い静的行にするかは任せる。完了は「3 サイズで欄が見える」と、上の契約を壊さないことで測る。

### 検討した他案（Alternatives Considered）

- **案 A: 説明文だけ短くする**: 1280×720 の高さ概算では足りない。却下（単独では）。
- **案 B: 選択時にパネルを入力欄まで自動スクロールする**: フライトプランがすぐ見えなくなり、欄が「画面内に無い」ことは変わらない。却下。
- **案 C: 設定を `absolute` / `fixed` で下端に固定する**: #160 の重なりが再発する。禁止。
- **案 D: #160 で後回しにした分割スクロールだけを入れる（上段全体をスクロール、設定は固定）**: 上段が短くなり、入力欄がまた隠れる。本スライスは入力欄側を残し、フライトプラン側を先に縮める。
- **案 E: 巡航・GO AROUND / DEPART の文字列規則や IAS 1–600 を先にする**: 利用者に見えるが、第一シナリオの Controller メモより後でよい。
- **案 F: #159 と #160 の残りテストだけを固める**: 価値はあるが利用者には見えない。本スライスは #160 の 2 件だけを、同じ右パネルの作業に含める。

### トレードオフ（Trade-offs）

- **メリット**: 短い画面でも、機を選んですぐメモを書ける。#160 の重なり防止をテストで少し厚くする。
- **デメリット / 受容する制約**: フライトプランの一覧は、一度に見える行が今より少なくなることがある（内部スクロールは残す）。常時出す説明は短くなる。設定はこれまでどおり、必要ならパネルをスクロールして触る。Jest / jsdom では「折りたたみ線の内側」をピクセルでは証明できない。見え方の完了はブラウザ証拠とする。

---

## 完了条件（Success Criteria）

1. **3 サイズで欄が見える。** Controller、既定到着サンプル、STAR 機（JAL505 に加え STCA ペアがある ANA404 / SKY303 など）選択、設定 3 枚は折りたたみ。1280×720・1440×900・1500×950 のそれぞれで、Altitude / Speed / Heading / RECORD が右パネルの可視領域に完全に入り、パネルの `scrollTop` は 0 のままフォーカス・入力・RECORD ができる。
2. **フライトプランは残る。** 同じ状態で、`Current:` と現在フィックス名が見える。残フィックスは内部スクロール（または同等の展開）で最後まで届く。一覧の削除や、サンプル JSON の短縮はしない。
3. **STCA は件数が見える。** ペアが 0–4 組でも件数見出しがスクロール箱の外にあり、一覧は内部スクロールで届く。件数の下に少なくとも 1 組分の行（CURRENT 行を含む）が切れずに入る。2 組以上でも方針 1 を壊さない。
4. **重ならない。** #160 の契約（`justify-between` なし、`#settingArea` はメモの後ろ、設定が欄を覆わない、未選択時の下寄せ可）。設定を展開したときは方針 4。
5. **構造テスト。**
   - 既存の `controllerSidePanel.test.tsx`（`justify-between` 禁止、文書順、設定は `#settingArea` 内）は残し、弱めない。
   - `#settingArea` の className に `\babsolute\b` / `\bfixed\b` / `\bsticky\b` が無い。パネル根の `overflow-y-auto` と `#settingArea` の `mt-auto` をピンする。
   - `ControllerPage` が `ControllerSidePanel` を描く（外すと落ちる）。
   - 説明の `<details>` が初期状態で閉じていること（`open` を付けると落ちる）。長い本文が初期状態で見えないこと。
   - フィックス一覧が、高さを制限した内部スクロール（または同等）の中にあり、制限を外すと（例: `max-h-*` / `overflow-y-auto` を削除）テストが失敗する。jsdom で幾何を断言しない。
   - STCA 件数見出しが overflow 一覧の子孫ではないこと、一覧の高さ上限（例: `max-h-14`）をピンする。見出しを一覧の中に戻すと失敗する。
5. **触れないもの。** Operator、メモの検証・矢印キー・同期ロジックの意味、Backend 全体、とくに MSAW 関連パス、BFF、サンプル。PR に `git diff --stat origin/main -- Frontend/app/operator/page.tsx Backend/src/main Frontend/app/api Frontend/data aip` が空であることの出力を貼る。`Backend/src/**/msaw/**` および `InitialClimbGeometry*` も空であること。
6. **README / 索引。** Frontend README の「右パネル配置」を、短い画面では**スクロールなしで**入力欄と RECORD が見えること、フライトプラン一覧は内部スクロールで高さを譲ること、設定はこれまでどおりメモの下で重ならないことに更新する。Instruction memo 節の検証規則は残す。未実装を書かない。ルート README のクイックスタート手順は増やさない。`spec/spec.md` の変更履歴に本 spec を 1 行足す。#160 の spec は Done のままにし、必要なら未解決事項へ「短い画面の可視は 20261206-controller-memo-visible へ」と 1 行足してよい。
7. **ブラウザ。** 完了条件 1–3 を実ブラウザで確認する。3 サイズについて、選択・設定折りたたみ（`scrollTop === 0` で欄が全部見える）、選択・ROUTE DISPLAY SETTINGS 展開（方針 4）、未選択（案内文が設定に覆われない）を撮る。1500×950 では有効な整数を RECORD し、リクエストまたは記録値を PR 本文に貼る。「手動で動作確認した」は、この証拠があるときだけチェックする。
8. **品質ゲート。** `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`。変更があれば `npm run test:mutation:changed -- --base origin/main`（`utility/**` を触らなければそのゲートは N/A でよい）。`--no-verify` は使わない。PR 本文は必須セクションを満たす。

---

## 影響範囲

- **変えるもの**: `Frontend/components/controllerSidePanel.tsx`、`instructionMemo.tsx`（説明の見せ方。検証・取得・矢印は意味を変えない）、`flightPlanDisplay.tsx`（一覧の高さ。取得と表示内容の意味は変えない）、`controllerSidePanel.test.tsx`、`flightPlanDisplay` / memo のテストで説明文や高さ契約を見る箇所、`Frontend/app/controller/page.tsx` のテスト追加、Frontend README、必要ならルート README の Controller 行、`spec/20261206-controller-memo-visible/spec.md`、`spec/spec.md` の変更履歴。任意で #160 spec の未解決 1 行。
- **変えないもの**: Operator、Backend（MSAW を含む）、BFF、サンプル、メモのパーサと矢印キー、設定チェックボックスの意味、レーダーキャンバス。

---

## 実装計画

### Phase 1

1. 説明を短い常時表示（または `<details>`）にし、フライトプラン一覧の高さを 1280×720 で欄が残るところまで譲る。`Current:` は残す。
2. #160 の構造テストを残し、className の `absolute` / `fixed` 禁止と、`ControllerPage` → `ControllerSidePanel` の配線テストを足す。説明と一覧高さの反証テストを足す。
3. README と `spec/spec.md` を、実装した見え方に合わせて更新する。
4. 3 サイズでブラウザ確認し、スクリーンショットと RECORD 結果を PR 本文に貼る。`scrollTop === 0` で欄が見えることを本文に書く。
5. Frontend の typecheck / lint / format / tailwind / test / build を最終ヘッドで実行し、末尾を貼る。

自己チェック 1–23 のうち、本スライスで特に守るもの:

- 1 / 19: 長い説明を戻す、一覧の高さ制限を外す、`justify-between` を戻す、`#settingArea` に `absolute` を付ける、`page.tsx` から `ControllerSidePanel` を外す、のそれぞれで、名前付きテストが落ちること。
- 6: Operator・API・サンプル・MSAW パスの diff が空であること。
- 7: 既存の #160 テストやメモ検証テストの期待値を、本仕様が許す範囲以外で緩めない。説明文を断言しているテストを直すときは、PR の「既存テストの変更」に spec 行を引用する。
- 10 / 13 / 15: 「スクロールなしで見える」は撮った画面と `scrollTop` の記録だけを根拠にする。
- 16: 入力の `type` や矢印キーは変えない。変えるなら理由を書く（本スライスでは不要なはず）。
- 17: ウィキノートは Agent Store のみ。リポジトリと PR には入れない。

適用外は PR 本文に `N/A: <理由>` と書く（新しい確定経路、type=number、矢印の再実装、新しいエラー寿命などは対象外）。

---

## 検証

- [x] 3 サイズ、設定折りたたみ、`scrollTop === 0` で欄と RECORD が見える（STCA 0–3 組・ANA404/SKY303 含む）
- [x] フライトプランの Current と、内部スクロールによる全フィックス
- [x] STCA 件数表示と内部スクロール（高さ上限）
- [x] 非重なり（折りたたみ・展開、未選択）
- [x] 構造テスト（#160 維持、absolute/fixed/sticky、mt-auto、overflow-y-auto、details closed、一覧・STCA 高さ）。戻すと失敗する
- [x] Frontend の typecheck / lint / format:check / tailwind:check / test / build
- [x] 必要なら `test:mutation:changed`
- [x] 触れないパスの `git diff --stat` が空（MSAW / `InitialClimbGeometry` を含む）

---

## 未解決事項（Unresolved Questions）

なし（採用案は上のとおり）。再検討候補（本 PR の範囲外）:

- 巡航・GO AROUND / DEPART への同じ文字列規則、パイロット IAS の 1–600、指示欄の矢印ハンドラ共有の整理、速度ポーリングのタイムアウト
- #159: 初回 fetch 途中での切替テスト（`instructionMemo.tsx` `:90` の `cancelled` 側）、spec テスト表の T-M5b、`:90–97` の帰属の書き方

---

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261206-controller-settings-overlap/spec.md](../20261206-controller-settings-overlap/spec.md)
- [Frontend/README.md](../../Frontend/README.md)
- 再現の参照: `#160` r1 の右パネル切取り（`pr160-r1-pr-1280x720-selected-collapsed.png`、`pr160-r1-pr-1440x900-selected-collapsed.png`）、findings の 1500×950 で RECORD が 7 px 下
