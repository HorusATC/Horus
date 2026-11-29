# 指示入力は整数だけ受け付ける（小数・指数表記の拒否）

## メタデータ

- **Status**: Implemented
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)、[spec/20261129-display-value-consistency/spec.md](../20261129-display-value-consistency/spec.md)、[spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- **リポジトリ配置**: `spec/20261129-instruction-input-integers/spec.md`
- **前提 main**: `d8168a0`（#157 拒否巡航高度の保持 マージ後）
- **API**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空。検証は Frontend のみ。

## 概要

Controller の Instruction memo と Operator の指示パネル（`ControlAircraft`、未マウントの `InputAircraftInfo`）は、高度・速度・針路を `type="number"` で受け、`Number(...)` または `parseInt(..., 10)` している。そのため小数（`.5`、`250.5`）や指数（`1e3`）が入ると、黙って数値化・丸め／切り捨てされ、API に整数として送られる。#154 は**表示**の整フィート化であり、入力の表記は見ていない。本スライスは、単位が整数である欄（高度は #155 の 100 ft 刻み、速度は kt、針路は度）で、**整った十進整数の文字列だけ**を確定する。`1e3` は 1000 に寄せない。API は変えない。1 PR。

## 背景・課題

### 一次資料（整数の針路・速度）

ICAO *Manual of Radiotelephony* (Doc 9432), 4th edition, 2007:

- §2.4.2 の例: 針路 100° / 080° は “heading one zero zero” / “heading zero eight zero”（3 桁の整度数）。
- §6.1.2: 管制の針路指示は磁方位の度。
- 例: “FLY HEADING 050”、“TURN LEFT HEADING 080”、“SPEED 250 KNOTS”、“REDUCING TO 210 KNOTS”（すべて整 kt・整度）。
- §2.8.3.5: heading and speed instructions はリードバック対象。Foreword は用語例の出典を Annex 10 Volume II と PANS-ATM (Doc 4444) とする。

高度の 100 ft 格子は #155（同書 §2.4.3 の整百フィート例）を維持する。ここから「1 ft / 0.1 kt / 0.1° や `1e3` のような表記では指示しない」とする。針路の運用表記は 001–360 の 3 桁で、本製品のメモは既存どおり **0 はその軸を記録しない、北は 360°**（`instructionMemo.tsx` の説明、`atcClearanceMemoLine.ts` :46–54）。ドメインの `Heading` は北を 0 として正規化するが、本スライスでは変えない。

### 現状（main `d8168a0`、コードで確認）

**Instruction memo**（`Frontend/components/instructionMemo.tsx`、Controller）

| 確認した振る舞い | 位置 |
|---|---|
| 3 欄とも `type="number"`。高度だけ `step=100` `min=0`。速度・針路に `step` なし | :220–226 |
| `onChange` は `Number(e.target.value)`。有限ならその数、否則 0。`1e3` → 1000、`250.5` → 250.5、`0x10` が渡れば 16、前後空白は 100 | :227–232 |
| 数値 state のため、`1e3` は確定前に 1000 と区別できなくなる | `altitude` / `groundSpeed` / `heading` の `useState`（number）と `value={value or ""}` :224 |
| RECORD は高度だけ 100 ft 格子を見て、外れなら API を送らない | :118–120 |
| 通過した値は `Math.round` して POST。針路はさらに `Math.min(360, Math.max(0, Math.round(heading)))` で**黙ってクランプ**（361 → 360） | :125–127 |
| Current state / 記録表示は #154 の整フィートのまま（入力の話ではない） | `memoEntryFromLocation` など |

実測（`Number` + `Math.round`）:

- 高度 `1e3` / `1E3` → 1000（格子を満たすので **POST instructedAltitude: 1000**）
- 高度 `16002.5` → 16002.5 は格子外で拒否（#155）。`100.0` は Number が 100 で通り得る
- 速度 `250.5` → **POST 251**（四捨五入）。`1e3` → **POST 1000**
- 針路 `90.4` → 90、`179.5` → 180、`1e2` → 100、`361` → 360（クランプ）
- 0 はその軸スキップ（既存）。空欄は 0 扱い

**パイロット指示**（`Frontend/components/controlAircraft.tsx` Operator、`inputInfoArea.tsx` の INSTRUCTION / CONFIRM。後者はページ未マウント、`controlAircraftApply.test.tsx` で同系統）

| 確認した振る舞い | 位置 |
|---|---|
| 同様に `type="number"`、高度だけ step/min | `controlAircraft.tsx` :78–83、`inputInfoArea.tsx` :58–63 |
| `parseInt(..., 10) or 0`。`1e3` → **1**（`e` で打ち切り）、`250.5` → 250（切り捨て）、`.5` → 0、`0x10` → 0、` 100 ` → 100、`-100` → -100（`or 0` は -100 を残す） | `controlAircraft.tsx` :88–91、`inputInfoArea.tsx` :68–71 |
| EXECUTE / CONFIRM は高度の 100 ft だけ見る。速度・針路の整数判定も範囲クランプもない | `controlAircraft.tsx` :26–35、`inputInfoArea.tsx` :24–32 |
| API へは state をそのまま JSON 化（再丸めなし） | `utility/api/controlAircraft.ts` `toDto` :10–21 |

そのためメモとパイロットで同じ `1e3` の行先が違う（1000 vs 1）。パイロットの速度 `250.5` は 250 が送られる。

**機体選択時の埋め込み**（`radarCanvas.tsx` :697–702）は既に `Math.round`。表示用の初期値であり、本スライスの「手入力の表記」とは別。変えない。

**バックエンド**（変更しない）

`ControlAircraftDto` は `int instructedHeading`（`@Min(0) @Max(360)`）、`int instructedAltitude`（`@Min(0)`）、`int instructedGroundSpeed`（`@Min(0)`）。IAS は `@Min(1) @Max(600)`。フロントが送る JSON はすでに整数になり得る。API を狭くしない（既存クライアントとサンプルのため）。小数の JSON をサーバーで拒否するかは範囲外。

**対象外の隣接入力（本 PR では触らない）**

フライトプランの巡航速度・GO AROUND / DEPART 上昇も `Number(...)` を使う。同じ穴はあるが、指示メモ／指示パネルに閉じて 1 PR にする。

### 課題

#154 で表示から長い小数は消えたが、同じ欄に `1e3` や `250.5` を入れると、ユーザーが書いていない整数がクリアランス／操縦目標になる。メモは四捨五入、パイロットは切り捨てで、系統が割れている。針路 361 はメモだけ 360 に落ちる。

### なぜ今か

#154 / #155 レビューと follow-up（「メモ入力が小数・1e3 を受け付ける」）の残り。格子拒否の上に、表記の規則を同じ 3 欄へ載せれば 1 PR で済む。

---

## 方針

### 決定方針

1. **対象は指示の 3 系統だけ。** Instruction memo、`ControlAircraft`、`InputAircraftInfo` の Altitude / Speed / Heading。いずれも確定時（RECORD / EXECUTE / CONFIRM）に、**生の入力文字列**を見る。数値に変換したあとの値だけを見ると `1e3` と `1000` を区別できない。
2. **受け付ける文字列。** 前後空白は除いてよい。残りの形は任意の符号なし、または先頭の `-` / `+` と**十進数字だけ**（例: `0`、`090`、`100`、`360`、` 250 `）。次は拒否し、API を送らない: 小数点（`.5`、`250.5`、`100.`、`100.0`）、指数（`1e3`、`1E3`、`1.5e3`、`2e2`）、十六進などそれ以外（`0x10`）。黙って丸め・切り捨て・クランプしない。
3. **値の意味は既存のまま、その上で範囲を見る。**
   - 高度: 非負の 100 ft 倍数（#155、0 はメモのスキップ）。文字列が整数でも 3050 は従来メッセージで拒否。
   - 速度: 0 以上の整数 kt（0 はメモのスキップ）。上限はこのスライスでは加えない。
   - 針路: 0–360 の整数。メモは 0 = スキップ、1–360 が記録（北は 360）。パイロットの 0 は従来どおり指令として送ってよい。**361 はクランプせず拒否**（メモ :127 の `Math.min` をやめる）。
4. **拒否時はドラフトとメッセージを残す。** 欄に typo が見え、API は送らない。高度の既存メッセージは維持。形式不正は短い共通メッセージ（例: `Enter a whole number`）。針路範囲は短い専用メッセージ。エラー寿命は R8: その欄の編集、機体切替、成功、そしてメモでは「Refresh inputs from current」で消す。無関係な欄の確定では、拒否中の他欄を消さない（#157 と同じ考え）。
5. **入力の DOM。** Chromium の `<input type="number">` は `1e` / `abc` / `0x10` を sanitize してから JS に渡すため、3 コンポーネントとも `type="text" inputMode="numeric"` で生文字列を保持する。明示的な `"0"` は既存の意味（メモの skip、パイロットの zero 指令）を維持するが、**空欄は 0 に化けず拒否**する。
6. **失った付随機能は utility で戻す。** `type="text"` へ置き換えても、ArrowUp / ArrowDown による増減は残す。高度は HTML `step="100" min={0}` と同じ lattice snap（on-step は ±100、off-step は押した方向の次の百。例: 3050↑→3100、3050↓→3000）で、0 未満にしない。速度は ±1 で 0 未満にしない。針路は ±1 で、入力範囲と同じ 0–360 にクランプする（`360` の ArrowUp は `360` のまま、`001` の ArrowDown は `0`）。高度の空欄から ArrowUp は `100`。不正な文字列が入っているときは値を変えず、エラー表示もそのままにする。
7. **共通パーサを一つに置く。** 文字列 → 整数 or 拒否。コンポーネントに `Number` / `parseInt` を残して系統を割らない。テストはコンポーネント経由（type / paste）で、ヘルパだけにしない（R1 / R4）。
8. **#154 の表示と #155 の格子、0 スキップ、未編集の実測コピーは維持。** Refresh / 選択時に入る整フィート実測が格子外でも欄には出せるが、RECORD / EXECUTE は従来どおり高度格子で拒否。
9. **API・バックエンド・サンプルは変えない。**

### 検討した他案

| 案 | 判断 |
|---|---|
| A. 生文字列を厳密な十進整数に限り、外れは拒否（採用） | `1e3` を 1000 と見なさない。系統差も消える |
| B. 数値が整数なら `1e3` や `100.0` も正規化して受ける | 表記の苦情を残す。却下 |
| C. 表示だけ整数化し、確定は今の `Number` / `parseInt` のまま | 問題そのもの。却下 |
| D. バックエンドの `int` に任せる | フロントが既に丸めて送るので防げない。API も変える。却下 |
| E. 巡航・復行・出発上昇も同じ PR で直す | 指示入力に閉じず肥大する。次の候補にする |

### トレードオフ

`1e3` や `250.5` が黙って別の整数にならない。`100.0` も拒否するので、小数点付きの「実は整数」は通り直す必要がある（意図した厳しさ）。針路 361 は以前メモが 360 に落としていたが、以後は拒否される。

---

## 完了条件

1. **有効な十進整数は確定できる。** メモ RECORD とパイロット EXECUTE / CONFIRM で、高度 `3000`、速度 `250`、針路 `090`（90 として送る）/ `360` が API にその整数で出る。表示上は `090` のままでもよい。メモの高度 0・速度 0・針路 0 は従来どおりスキップ（POST してよいが軸は未記録）。
1a. **ArrowUp / ArrowDown が使える。** 高度は HTML `step="100" min={0}` と同じ lattice snap（on-step ±100、off-step は方向の次の百。例: 3050↑→3100）。速度と針路は 1 単位で増減する。高度と速度の ArrowDown は 0 で止まる。針路も 0–360 に収め、`360` の ArrowUp は `360` のまま、`001` の ArrowDown は `0` になる。空欄から ArrowUp は高度 `100`、速度 `1`、針路 `1`。不正な文字列のときは矢印キーで値を変えない。
2. **小数・指数・sanitize されていた文字列は確定できない。** 少なくとも次を type または paste し、メッセージが出て、`expectNothingCommitted`（該当 POST / `controlAircraft` / `postAtcClearance` が呼ばれない）: `.5`、`250.5`、`100.0`、`1e3`、`1E3`、`1e`、`abc`、`0x10`、空欄。高度 `1e3` を 1000 として送らない。パイロットの `1e3` を 1 として送らない。`0x10` を 10 として送らない。空欄を 0 として送らない。拒否後、欄には拒否した文字列（またはユーザーが直すまでのドラフト）が残り、1000 / 1 / 10 に置き換わらない。
3. **針路範囲。** `361` と負の針路は拒否し、360 や 0 にクランプして送らない。`360` は受ける。
4. **#155 の高度格子は維持。** 整数の `3050` は従来メッセージで拒否。`3000` は通る。
5. **エラー寿命（R8）。** その欄の編集、機体切替、成功で消える。他欄の確定で、拒否中の欄を消さない。
6. **同じエンティティの再描画（セルフチェック 12）。** 拒否ドラフトがある状態で、同じ callsign のまま親／現在値が再描画されても、ドラフトとエラーは残る。ドラフトが無いときは新しい選択値に追従し、古い値を書き戻さない（機体切替はリセット）。
7. **範囲外は変えない。** 下記 R6。
8. **Frontend README** の Instruction memo / Operator 指示の段落に、十進整数のみ・`1e3` や小数は拒否・針路 0–360（361 はクランプしない）を、実装した範囲だけ書く。
9. **品質ゲート。** PR 本文にテンプレート必須見出し（反証テスト、確定経路、変異テスト（変更行）、既存テストの変更、触れないファイル）。最終 head で `cd Frontend && npm run test:mutation:changed -- --base origin/main`。`utility/**` の Survived / NoCoverage は 0。typecheck / lint / format:check / tailwind:check / test / build の末尾を本文に貼る。
10. **ブラウザ確認（セルフチェック 13）。** 実際に Controller / Operator で paste し、ネットワーク（または失敗時はリクエストが無いこと）の値を PR 本文に貼る。例: `1e3` 拒否で POST なし、`3000` / `250` / `360` は送った JSON。確認していなければ「手動で動作確認した」をチェックしない。
11. Frontend の typecheck / lint / format:check / tailwind:check / test / build が通る。CI が通る。

### 反証テスト（R1）

フィクスチャは拒否文字列と「正規化したら送られてしまう整数」を必ず違うものにする（R2。例: `1e3` vs 1000、`250.5` vs 250 と 251、パイロットの `1e3` vs 1）。テストはコンポーネント経由。

| ID | 振る舞い | 戻し方 | 落ちるテスト |
|---|---|---|---|
| T1 | メモ: `1e3` を高度に入れて RECORD しても POST なし。1000 も送られない。ドラフトは `1e3` のまま | `Number()` に戻す | `instructionMemo` で paste/type `1e3` → `expectNothingCommitted`、本文に 1000 が出ない、欄が `1e3` |
| T2 | メモ: 速度 `250.5` / 針路 `90.4` を RECORD しても POST なし（251 や 90 にしない） | `Math.round` して送る実装に戻す | 同上、payload に 251 / 90 が出ない |
| T3 | パイロット EXECUTE と InputAircraftInfo CONFIRM: 速度 `1e3` を送らない（1 にも 1000 にもしない）。`250.5` を 250 で送らない | `parseInt(..., 10)` に戻す | `controlAircraftApply` 系。両方のコンポーネント |
| T4 | 針路 361 を送らず、360 にクランプしない | `Math.min(360, ...)` を戻す | メモとパイロット |
| T5 | 合法整数 `3000` / `250` / `360`（と `090`）は送られる | 整数まで拒否する | 受け入れテスト |
| T6 | 整数の 3050 は 100 ft メッセージで拒否（#155） | 格子チェックを外す | 既存テストを維持・必要なら拡張 |
| T6a | ArrowUp / ArrowDown で高度は lattice snap（3050↑→3100 など）、速度・針路は ±1。空欄 / 下限 / 針路 360 上限 / 不正値据え置きが効く。off-step から ↑ して RECORD/EXECUTE すると snap 後の値が送られる | keydown ハンドラを外す、または snap を ±step だけに戻す | `instructionMemo` / `controlAircraftApply` の arrow-key tests、`instructionFieldStepper.test.ts` |
| T7 | エラーが編集・切替・成功で消える。他欄確定では拒否ドラフトが残る | クリアを外す、または他欄で消す | メモとパイロット |
| T8 | 同じ callsign の再描画で拒否ドラフトが残る。切替後は残らない（項目 12） | props 効果で常にリセット / 切替で残す | ステートフル再描画 |

確定経路（R4）: 各欄 × RECORD または EXECUTE / CONFIRM。メモに Enter 確定が無いならボタンのみでよい。受け入れと拒否を両方。`blurUntouched` / `expectNothingCommitted` を使える経路で使う。

### 範囲外をピンするテスト（R6）

| 不変 | ピン |
|---|---|
| 高度 100 ft 格子と 0 スキップ、北は 360 | T5 / T6 と既存メモテスト |
| Current state の整フィート表示（#154） | 既存 `instructionMemo` の 11653.999… / `.5` 表示テストを弱めない（R7）。これは入力確定ではない |
| 開始高度 53 / 54 / 30999 | 既存 `InitialPositionEditor` M4 |
| 巡航高度の 100 ft 拒否と #157 の保持 | 既存 `AircraftRouteEditor` / `OdGroupSection` テスト。本 PR で触らない |
| Backend / BFF / サンプル / aip | `git diff --stat origin/main -- Backend/src/main Frontend/app/api Frontend/data aip` が空 |

GO AROUND / DEPART、巡航速度、開始高度、JSON 取り込み、`Heading` ドメインの北=0 正規化は触らない。

---

## 影響範囲

- **変えるもの**: `instructionMemo.tsx` とテスト、`controlAircraft.tsx`、`inputInfoArea.tsx`、`controlAircraftApply.test.tsx`、共通の整数入力パーサ（`utility` 配下を推奨）、`Frontend/README.md`、本 spec。
- **変えないもの**: Backend、API、サンプル、#154 表示ヘルパの意味、#155 の格子判定、巡航／復行／出発、レーダー選択時の `Math.round` 埋め込み。
- **README**: `Frontend/README.md` の指示メモと Operator 指示の段落。

## 実装計画

1. 生文字列用の整数パーサとテスト。
2. 3 コンポーネントを文字列ドラフト（または同等）にし、確定時に形式・範囲・高度格子を見る。針路クランプを削除。
3. T1–T8 と R8 / 項目 12 をコンポーネントテストで固定。README を更新。
4. ブラウザで paste し、POST の有無と JSON を PR 本文に貼る（項目 13）。

## 検証

上記テスト、lint / format / jest / build、`test:mutation:changed`、CI。ブラウザは完了条件 10。

## 未解決事項

なし（採用案は上のとおり）。再検討候補:

- 巡航・復行・出発上昇へ同じ文字列規則を広げるか（案 E、次 PR）。
- `100.0` を整数として受けるか（本スライスは拒否）。
- パイロット IAS チェック時に 1–600 をフロントでも見るか（本スライスは DTO に任せ、整数と非負のみ）。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)
- [spec/20261129-display-value-consistency/spec.md](../20261129-display-value-consistency/spec.md)
- [spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- [AGENTS.md](../../AGENTS.md)
- ICAO, *Manual of Radiotelephony* (Doc 9432), 4th edition, 2007, §§2.4.2, 2.8.3.5, 6.1.2
