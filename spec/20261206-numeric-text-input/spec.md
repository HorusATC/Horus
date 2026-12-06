# 数値入力欄を共通の `NumericTextInput` に置き換え、`type="number"` の例外をゼロにする

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（#166。ESLint 禁止と 13 か所の理由つき抑止の導入）、[spec/20261129-instruction-input-integers/spec.md](../20261129-instruction-input-integers/spec.md)（整数パーサの先行例）、[spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)、[spec/20261129-rejected-altitude-preserved/spec.md](../20261129-rejected-altitude-preserved/spec.md)、[spec/20261206-doc-prune-and-fact-lint/spec.md](../20261206-doc-prune-and-fact-lint/spec.md)（#165）
- **リポジトリ配置**: `spec/20261206-numeric-text-input/spec.md`
- **前提 main**: `20db339`（#165 マージ後）。下記の行番号はこの commit のもの。
- **API**: 変えない。`Backend/**`、`Frontend/app/api`、`Frontend/data`、`Frontend/public` の差分は空。
- **並行目標**: なし（Frontend だけを触る。Backend は触れない）。

## 概要

Frontend には `<input type="number">` が **13 か所**あり、どれも `// eslint-disable-next-line no-restricted-syntax -- …` で ESLint の禁止を外している。ブラウザの数値欄は `1e5` を受け付け、`-` や `abc` を空文字にし、ホイールで値が動く。そのうえ 13 か所の確定経路はまちまちで、**欄を空にすると 0 が確定する欄が 11 ある**（うち 6 欄は実測、残り 5 欄は同じコード経路。下表）。例えば O/D グループの巡航高度と速度を空にして Apply すると、グループ全機の巡航高度 0・速度 0 が書き込まれる。

共通の部品 `NumericTextInput`（`type="text"`、`inputMode`、文字列バッファ、blur / Enter で確定、純関数 `parseNumericText` で検証、欄ごとの範囲と整数 / 小数の規則、不正状態の表示）を 1 つ作り、13 か所すべてをこれに置き換え、**13 の抑止コメントをすべて消す**。ESLint の禁止は例外ゼロになり、それをテストで固定する。API は変えない。1 PR。

## 背景・課題

### 現状（main `20db339`、コードと使い捨てプローブで確認）

13 か所の抑止コメントは #166 で「理由つきで残す」ことにしたもので、移行は別 spec とされた。5 ファイルに散らばり、確定経路が 3 種類あり、確定の関数も欄ごとに別（`Number`、`parseNum`、`positiveNumber`、`resolveWholeNumberDisplayInput`）である。

- 打鍵ごとに `Number(...)` を状態へ入れる（表示範囲、O/D 巡航高度・速度）。
- blur で確定する（開始状態 6 欄、機体の巡航高度・速度）。
- 文字列のまま持ち、ボタンで検証する（GO AROUND / DEPART の上昇高度）。

プローブ（`/tmp` の使い捨て jest。リポジトリに残していない。jsdom 上の値で、実ブラウザの `type=number` はさらに `1e5`・`-` で挙動が違う）で測った、main の「空・負・巨大」:

| 操作                                                    | 結果                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| O/D 巡航高度と速度を空にして Apply                      | `onRouteChange(…, {cruiseAltitude: 0, cruiseSpeed: 0})`                  |
| 開始状態 Lon を空にして blur                            | `{longitude: 0}`                                                         |
| 開始状態 Alt を空にして blur                            | `{altitude: 0}`                                                          |
| 開始状態 Lat に 999、Hdg に 400、GS に -5、VS に 100000 | すべてそのまま確定                                                       |
| GO AROUND の高度を空にして押す                          | `goAround("JAL101","RJTT","16R", 0)`（Backend は `@Min(1000)` で 400）   |
| GO AROUND に 100000                                     | `goAround(…, 100000)`（Backend は `@Max(45000)` で 400）                 |
| 表示範囲を空にする                                      | 範囲が `0` になる（`CoordinateManager` は `canvasWidth / range` で割る） |
| 表示範囲に 99999                                        | `99999` のまま                                                           |

### 13 か所の一覧（抑止コメントはそれぞれ 1 行上）

「現状」は main のコード（`:行`）と上のプローブから。**新しい範囲の出典**が「Backend」「Frontend」のものは既存の定数・検証から取った。**PdM 決定**は出典が無いか、複数の出典から 1 つを選んだもので、理由を書く。外部の ATC・航空機性能資料は今回確認していないので引用しない。

| #   | ファイル:行                                      | 欄                 | 単位   | 現状（空 / 負 / 巨大 / 小数）                                                                                                                                                 | 新しい規則                                                 | 範囲の出典                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------ | ------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `components/displayRangeSetting.tsx:29`          | 表示範囲           | km     | 打鍵ごとに `Number` を即反映（`:8–16`）。空 → 0。負・99999 を受理。`min=10 max=4000` は助言のみ。進捗バーの幅（`:57`）は未クランプ                                            | 整数 10–4000                                               | Frontend: 同ファイルの `min`/`max`（`:32–33`）とラベル `10km`・`4000km`（`:48`, `:50`）。**整数は PdM 決定**（HTML 既定 step=1 に合わせた。小数のレンジに用途が無い）                                                                                                              |
| 2   | `flight-plan-setup/InitialPositionEditor.tsx:90` | Lat                | 度     | blur で `parseNum`（`:16–19`）。空 → 0。999 を受理。毎回の blur で再確定（未編集でも `onUpdate`）                                                                             | 小数 -90–90                                                | **PdM 決定**: 緯度の定義域。Backend は `@NotNull Double` のみ（`InitialPositionDto`）。この範囲を狭める出典なし。外部資料は未確認                                                                                                                                                  |
| 3   | 同 `:102`                                        | Lon                | 度     | 同上                                                                                                                                                                          | 小数 -180–180                                              | **PdM 決定**: 経度の定義域。同上                                                                                                                                                                                                                                                   |
| 4   | 同 `:114`                                        | Alt                | ft     | `resolveWholeNumberDisplayInput`（`:53`）。空 → 0。負・巨大・小数（12.5）を受理。未編集 blur は確定しない（既存テスト）                                                       | 整数 0–60000                                               | Backend: `AircraftCharacteristics` の `minAltitude 0`、`FighterJet` の `maxAltitude 60000`（旅客機 42000、ヘリ 10000）。**最大値は PdM 決定**（機種を問わない最も広い値。`InitialPositionDto.altitude` は `Integer`）                                                              |
| 5   | 同 `:125`                                        | Hdg                | 度     | 空 → 0。400 を受理。`min=0 max=359` は助言のみ（`:129–130`）                                                                                                                  | 整数 0 および 1–360 を受理。確定時 360→0（送信値は 0–359） | **PdM 決定**: ATC フレーズでは北を 360 と言う。API / DEPART は 0–359 のまま。360 を受理して 0 に折り畳む。0 も受理。361 は拒否                                                                                                                                                     |
| 6   | 同 `:138`                                        | GS                 | kt     | 空 → 0。-5 を受理                                                                                                                                                             | 整数 0–1500                                                | Backend: `FighterJet` の `maxSpeed 1500`（旅客機 500、ヘリ 150）、`minSpeed` は 0 が下限。**PdM 決定**（最も広い値）。`InitialPositionDto.groundSpeed` は `Integer`                                                                                                                |
| 7   | 同 `:149`                                        | VS                 | ft/min | 空 → 0。100000 を受理                                                                                                                                                         | 整数 -15000–15000                                          | Backend: `FighterJet` の `maxClimbRate 15000`（旅客機 1640、ヘリ 2000）。**降下側の上限は Backend に別定数が無く、上昇側と対称にしたのが PdM 決定**                                                                                                                                |
| 8   | `components/flightPlanControl.tsx:139`           | GO AROUND 上昇高度 | ft     | 文字列を保持し、ボタンで `Number`（`:160–171`）。空 → 0 を送る。100000 を送る。負と 100 の倍数でない値は拒否済み。0–999 は通る                                                | 整数 1000–45000、100 刻み                                  | Backend: `GoAroundRequestDto` `@Min(1000) @Max(45000)`、Frontend: `ATC_ALTITUDE_STEP_FT`                                                                                                                                                                                           |
| 9   | 同 `:200`                                        | DEPART 上昇高度    | ft     | 同上（`:228–239`）                                                                                                                                                            | 同上                                                       | Backend: `DepartRequestDto` / `ScenarioDepartDto` の同じ `@Min/@Max`。`flightPlanControl.tsx:211-217` の針路欄は既に `type="text"` で触らない                                                                                                                                      |
| 10  | `flight-plan-setup/OdGroupSection.tsx:248`       | グループ巡航高度   | ft     | 打鍵ごとに `Number` を状態へ。空 → 0 かつ **Apply で 0 が通る**（`isAtcAltitudeMultipleOf100(0)` が真）。-100・3050 は Apply で拒否。上限なし。表示は未丸め（31000.4 のまま） | 整数 100–45000、100 刻み                                   | 最小: 機体側（`AircraftRouteEditor.tsx:177` の `parsed <= 0`）と揃える。100 刻み: `ATC_ALTITUDE_STEP_FT`。**最大 45000 は PdM 決定**: 巡航高度の上限はどこにも無い。Backend の DEPART / GO AROUND の `@Max(45000)` を流用。旅客機の `maxAltitude` は 42000、サンプルの最大は 37000 |
| 11  | 同 `:264`                                        | グループ巡航速度   | kt     | 打鍵ごとに `Number`、**検証なし**。空 → 0 が全機へ。負も通る                                                                                                                  | 整数 1–600                                                 | Backend: `ControlAircraftDto.instructedIndicatedAirspeed` `@Min(1) @Max(600)`。**巡航速度への流用は PdM 決定**（`FlightPlanDto.cruiseSpeed` は `@NotNull Integer` のみ。サンプルは 250–480）                                                                                       |
| 12  | `flight-plan-setup/AircraftRouteEditor.tsx:388`  | 巡航高度           | ft     | blur で確定（`:158–196`）。空 → 保存値へ戻す（中断）。0・負・100 の倍数でない値は拒否して下書きと文言を保持。上限なし（1e7 が通る）。未編集 blur は確定しない                 | 整数 100–45000、100 刻み                                   | #10 と同じ                                                                                                                                                                                                                                                                         |
| 13  | 同 `:412`                                        | 巡航速度           | kt     | blur で `positiveNumber`（`:113`）。0 以下・NaN は無言で保存値へ戻す。小数（450.5）・巨大を受理                                                                               | 整数 1–600                                                 | #11 と同じ。無言の戻しは、エラー表示 + 下書き保持に変える                                                                                                                                                                                                                          |

### 課題（Problem Statement）

- 空欄が 0 になる欄が 11（#1–#11）ある。うち #10 #11 は Apply でグループ全機に書き込む。#8 #9 は Backend が 400 を返す値をそのまま送る。#12 は中断（保存値へ戻す）、#13 は無言で保存値へ戻すので、0 にはならない。
- 確定経路が 3 種類あり、範囲と整数規則が欄ごとに違う（または無い）。
- 例外 13 件が残る限り、ESLint の禁止は「理由を書けば通る」ままである。#166 のレビューでも、その理由コメントが事実と違うことが指摘された。
- ユーザー方針（2026-12-06）: コードのコメントは原則不要。振る舞いは型・名前・テストで表す。

### なぜ今か

#166 で「理由つきの抑止」まで入った。ここで移行しないと、13 件の抑止とその理由コメントが残り続ける。#165 が文書を削ったので、README の記述（「スピンボタンの非表示」）を直す好機でもある。

---

## 方針

### 決定方針（Decision）

1. **純関数 `parseNumericText(text, rule)`**（`Frontend/utility/input/parseNumericText.ts`）。
   - `NumericRule` は判別付き union: `{ kind: "integer"; min; max; step?; foldMaxToMin? } | { kind: "decimal"; min; max }`。`step` / `foldMaxToMin` は integer のときだけ書ける（型で縛る）。`foldMaxToMin` 時は範囲通過後に `value === max` なら `min` を返す（Hdg の 360→0）。
   - 戻り値は `{ ok: true; value } | { ok: false; reason }`。`reason` は `"empty" | "syntax" | "not-integer" | "below-min" | "above-max" | "off-step"`。検査順は **empty → syntax → not-integer → 範囲（below-min / above-max）→ off-step**。
   - 構文は前後の空白を除いたあと、整数 `^[+-]?\d+$`、小数 `^[+-]?\d+(\.\d+)?$`。指数（`1e5`）・16 進・桁区切り・全角数字・`.5`・`5.`・`Infinity` は `syntax`。整数規則の欄に `12.5` / `12.0` は `not-integer`。符号は先行例 `parseWholeNumberString` と同じく `+` も許す。
   - 返す値は有限、`-0` は `0` に直す。巨大な桁列は `Number` が `Infinity` になっても `above-max` で拒否する。
2. **規則の表 `numericFieldRules`**（`Frontend/utility/input/numericFieldRules.ts`）。上の「新しい規則」を 10 個の名前つき定数にする: `displayRangeKm`、`startLatitudeDeg`、`startLongitudeDeg`、`startAltitudeFt`、`startHeadingDeg`（`foldMaxToMin`）、`startGroundSpeedKt`、`startVerticalSpeedFpm`、`cruiseAltitudeFt`、`cruiseSpeedKt`、`climbAltitudeFt`。`as const satisfies Record<string, NumericRule>`。表示範囲の `10` / `4000`（`displayRangeSetting.tsx:32–33, 48–57`）は `displayRangeKm` から導く。マジックナンバーを 1 か所にする。
3. **部品 `NumericTextInput`**（`Frontend/components/NumericTextInput.tsx`）。
   - props: `rule`、`value: number`（最後に確定した有効値）、`onCommit(n: number)`、`format?(n: number): string`（既定 `String`。開始状態の Alt と機体の巡航高度は `formatDisplayWholeNumber`）、`onEdit?()`（打鍵ごと）、`onInvalidChange?(invalid: boolean)`、`messages?`（reason ごとの文言の上書き）、`aria-label` / `id` / `title` / `placeholder` / `className`。
   - `type="text"`、`inputMode` は integer → `numeric`、decimal → `decimal`。`min` / `max` / `step` 属性は付けない。
   - 文字列バッファ。**打鍵では確定しない**。blur と Enter で `parseNumericText` を通す。Escape でバッファを `format(value)` に戻す。
   - 有効なら `onCommit(value)` を呼びバッファを `format(value)` に整える。**ただしバッファが `format(value)` と同じ文字列なら確定しない**（未編集 blur、表示用に丸めた値を保存値と取り違えない。既存の M3 / T7 / R5 と同じ）。
   - **空は中断**: 確定せず、エラーも出さず、バッファを `format(value)` に戻す。空が 0 になる経路をなくす。
   - 不正（empty 以外）は `aria-invalid="true"`、`role="alert"` の文言を出し、バッファ（下書き）と `value`（最後の有効値）を保つ。`onInvalidChange(true)`。**編集・有効な確定・Escape で消える**（R8）。
   - 不正の間は、親の `value` が変わってもバッファを上書きしない。有効なときは親の `value` にバッファを追従させる。これで `cruiseAltDraftRejectedRef` 相当（OdGroupSection / AircraftRouteEditor の `useRef` と `resolveGroupCruiseAltitude` / `resolveCruiseAltitude`）が部品の中の 1 つの規則になり、各画面から消える。
   - 文言は reason ごとの既定（`Enter a whole number from {min} to {max}` など）に、規則側で上書きできる。**climb / cruise 高度**（`climbAltitudeFt` / `cruiseAltitudeFt`）では、`syntax`・`not-integer`・`off-step` のみ既存の `ATC_ALTITUDE_STEP_ERROR_MESSAGE` で上書きする。**`below-min` / `above-max` は既定の範囲メッセージ**（刻み文言は範囲内の真正な step 違反だけ）。
4. **13 か所を置き換える**。呼び出し側の 13 の `eslint-disable` 行と、`type="number"`、`min` / `max` / `step` 属性、`[appearance:textfield]…` の Tailwind クラスを消す。`cruiseAltError` など呼び出し側のエラー状態と `positiveNumber` / `parseNum` は、部品へ移った分だけ削除する。
   - #8 #9（GO AROUND / DEPART）: 文字列状態を、確定値（number）と `invalid` に変える。**`invalid` の間は GO AROUND / DEPART ボタンを `disabled` にする**。最後の有効値（3000）を黙って送らないため。打鍵の途中でボタンを押しても、押下前の blur で確定されてから押される（React の離散イベントは blur の再描画が click より先）。
   - #10（O/D グループ）: Apply が使うのは確定値。`invalid` で、ルート・速度が変わらないときの Apply は何も確定しない（既存 T5 と同じ）。
   - #1 表示範囲: 打鍵ごとの反映をやめ、確定したときだけ context を更新する。
5. **例外ゼロの固定**（`Frontend/test-utils/eslintNoNumberInput.test.ts` に追加）。
   - 本番ソース（`components` `app` `utility` `context` `types`）に `no-restricted-syntax` を無効化するコメントが **0 個**（`eslint-disable`、`-next-line`、`-line`、ブロック、ルール名なしの `eslint-disable` を数える）。
   - 実設定の Linter を `allowInlineConfig: false` で本番ソース全体に当てて、number 入力の違反が **0 件**。コメントの書き方を工夫しても抜けられないようにする。
   - 「理由つき抑止が通る」ことを確かめる既存テストは、抑止の逃げ道をなくすので削除する（下の「既存テストの変更」）。
   - `Frontend/.eslintrc.json` の禁止メッセージから「やむを得ない場合は `// eslint-disable…`」と、テスト用の補助にすぎない `Frontend/test-utils/commit.ts` を確定経路として指す言い回しを外し、`NumericTextInput` を指す。**selector は変えない**。
6. **新しい説明コメントは足さない**。ユーザー方針（2026-12-06）に従い、新規コードの意図は型・名前・テストで表す。残してよいのは、コードで表せない「なぜ」だけ（今回の差分には無い想定）。**13 の抑止コメントと、置き換えで不要になる既存コメント（`cruiseAltDraftRejectedRef` の説明など）は削除する**。確認: `git diff origin/main -- 'Frontend/**/*.ts' 'Frontend/**/*.tsx' | rg '^\+\s*(//|/\*|\*\s)'` が空。
7. **既存の確定経路の挙動は変えない**。未編集の blur は確定しない。他欄の編集は元の値を送る。拒否した下書きと文言は、保存・並べ替え・props 更新をまたいで残り、編集・対象切替・成功で消える。変えるのは次の 3 つだけ（利用者に見える）: (a) 空 → 0 の確定が、中断（保存値へ戻す）になる。(b) 範囲外・小数（整数欄）・指数表記は、確定せずエラー表示になる。(c) 数値欄の上下矢印・ホイールが効かなくなる。

### 検討した他案（Alternatives Considered）

- **案 A: `type="number"` を残し、`onChange` で検証する**。採用しなかった理由: `1e5`・`-`・`abc` を空文字にする性質は、イベントの時点で失われている。禁止の理由そのもの。
- **案 B: 画面ごとに `type="text"` に直す**。採用しなかった理由: 確定経路・範囲・不正状態が 13 通りになり、今回の問題がそのまま残る。
- **案 C: react-hook-form や zod の導入**。採用しなかった理由: 依存追加。必要なのは 10 規則の整数 / 小数検査だけで、既存の `parseWholeNumberString` の延長で足りる。
- **案 D: `input-number` 系の外部部品**。採用しなかった理由: 同上。矢印・ホイール操作も不要。
- **案 E: 不正のときも最後の有効値を確定したままにする（ボタンは無効にしない）**。採用しなかった理由: GO AROUND で 3050 と打ったのに 3000 が送られる。クリアランスを黙って別の値にする。

### トレードオフ（Trade-offs）

- **メリット**: 空 → 0 が 11 欄から 0 欄になる。範囲と整数規則が 1 か所の表になる。抑止 13 件とそのコメントが消える。例外ゼロがテストで固定される。
- **デメリット / 受容する制約**:
  - 上下矢印とホイールで値を動かせなくなる（「矢印キーが欲しい」という #8–#12 の抑止理由が使えなくなる）。
  - 全角数字（IME）は `syntax` で拒否する。`type="number"` も全角は受けなかったので悪化はしない。
  - 巡航高度の最大 45000、巡航速度の最大 600 は新しい拒否になる。サンプルシナリオ（最大 37000 / 480）は通る。
  - 開始状態の Hdg は 0 と 1–360 を受理し、確定時に 360→0 とする（送信・API は 0–359 のまま）。矢印キーとホイール刻みは意図的に提供しない。

---

## 完了条件（Success Criteria）

- [ ] `rg 'type=\{?["`]?number' Frontend --glob '!node_modules' --glob '!**/_.test._' --glob '!Frontend/test-utils/**'` が 0 件。`rg 'no-restricted-syntax' Frontend/{app,components,context,types,utility}` が 0 件。
- [ ] `Frontend/test-utils/eslintNoNumberInput.test.ts` に、本番ソースの `no-restricted-syntax` 無効化が 0 個であることのテストと、`allowInlineConfig: false` で number 入力の違反が 0 件であることのテストがある。
- [ ] 上の 13 か所すべてが `NumericTextInput` を使い、表の規則を `numericFieldRules` から受ける（`rg 'NumericTextInput' Frontend/components` に 13 か所）。
- [ ] 13 欄のどれも、空にして blur しても確定値が変わらない（`onCommit` / `onUpdate` / `onRouteChange` / `goAround` / `depart` が呼ばれない）。空 → 0 が確定していた 11 欄（#1–#11）も含む。
- [ ] 13 欄のどれも、最小値・最大値は確定し、最小値 -1・最大値 +1・`1e5` は確定せず、不正表示になる（欄ごとのテスト 13 本）。
- [ ] `parseNumericText` のテストが下の表の全行を通り、`utility/**` の変異テスト（`npm run test:mutation:changed -- --base origin/main`）が Survived / NoCoverage 0。
- [ ] 既存テストは件数が減らない。変更してよいのは下の「既存テストの変更」の 3 種類だけ。
- [ ] テスト件数: main `20db339` の **69 スイート / 490 テスト**から、**73 スイート / 約 566+ テスト**（Hdg の 0 / 360→0 / 361 行を含む）。ずれたら PR 本文に理由を書く。
- [ ] 差分に追加されるコメント行が 0（上の `git diff … | rg` が空）。
- [ ] `Frontend/README.md` が更新され、「スピンボタンの非表示」の記述がなく、数値入力欄の規則が書かれている（README-TOUCH）。
- [ ] `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build` がすべて合格。
- [ ] `git diff --stat origin/main -- Backend AGENTS.md .cursor .github scripts` が空。

### テスト件数の増減

| ファイル                                                                                                    | 新規 / 変更       | 本数                                                             |
| ----------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------- |
| `utility/input/parseNumericText.test.ts`                                                                    | 新規              | 約 43（表 34 行 + Hdg 折り畳み行 + 不変条件 4）                  |
| `components/NumericTextInput.test.tsx`                                                                      | 新規              | 18                                                               |
| `components/numericFieldSites.test.tsx`                                                                     | 新規（1 欄 1 本） | 13                                                               |
| `components/displayRangeSetting.test.tsx`                                                                   | 新規              | 2                                                                |
| `components/flightPlanControl.test.tsx`                                                                     | 追加              | +4（GO AROUND / DEPART × 2）                                     |
| `test-utils/eslintNoNumberInput.test.ts`                                                                    | 追加 2、削除 1    | +1                                                               |
| 既存 4 ファイル（`OdGroupSection` / `AircraftRouteEditor` / `InitialPositionEditor` / `flightPlanControl`） | 本数は不変        | 0                                                                |
| **合計**                                                                                                    |                   | **約 +76〜+80**（490 → 約 566+、スイート 69 → 73。Hdg 行で調整） |

### `parseNumericText` のテスト表（it.each の 34 行）

`I` = `{kind:"integer", min:0, max:100}`、`D` = `{kind:"decimal", min:0, max:100}`、`S` = `{kind:"integer", min:100, max:45000, step:100}`、`N` = `{kind:"integer", min:-10, max:10}`。

| #   | 規則                                                 | 入力                                    | 期待                                                |
| --- | ---------------------------------------------------- | --------------------------------------- | --------------------------------------------------- |
| 1   | I                                                    | `""`                                    | `empty`                                             |
| 2   | I                                                    | `"   "`                                 | `empty`                                             |
| 3   | I                                                    | `"-"`                                   | `syntax`                                            |
| 4   | I                                                    | `"+"`                                   | `syntax`                                            |
| 5   | I                                                    | `"abc"`                                 | `syntax`                                            |
| 6   | I                                                    | `"1e5"`                                 | `syntax`                                            |
| 7   | I                                                    | `"0x10"`                                | `syntax`                                            |
| 8   | I                                                    | `"1,000"`                               | `syntax`                                            |
| 9   | I                                                    | `"１２"`（全角）                        | `syntax`                                            |
| 10  | I                                                    | `"Infinity"` / `"NaN"`（2 入力で 1 行） | `syntax`                                            |
| 11  | I                                                    | `" 12 "`                                | `ok 12`                                             |
| 12  | I                                                    | `"\t12\n"`                              | `ok 12`                                             |
| 13  | I                                                    | `"12.5"`                                | `not-integer`                                       |
| 14  | I                                                    | `"12.0"`                                | `not-integer`                                       |
| 15  | D                                                    | `"12.5"`                                | `ok 12.5`                                           |
| 16  | D                                                    | `".5"`                                  | `syntax`                                            |
| 17  | D                                                    | `"5."`                                  | `syntax`                                            |
| 18  | D                                                    | `"1.2.3"`                               | `syntax`                                            |
| 19  | I                                                    | `"+5"`                                  | `ok 5`                                              |
| 20  | I                                                    | `"007"`                                 | `ok 7`                                              |
| 21  | I                                                    | `"0"`                                   | `ok 0`（最小の境界）                                |
| 22  | I                                                    | `"-1"`                                  | `below-min`                                         |
| 23  | I                                                    | `"100"`                                 | `ok 100`（最大の境界）                              |
| 24  | I                                                    | `"101"`                                 | `above-max`                                         |
| 25  | I                                                    | `"9"` を 400 個                         | `above-max`（`Infinity` の保護）                    |
| 26  | D                                                    | `"99.9999999"`                          | `ok`                                                |
| 27  | D                                                    | `"100.0000001"`                         | `above-max`                                         |
| 28  | N                                                    | `"-0"`                                  | `ok`、`Object.is(value, 0)` が真（`-0` を返さない） |
| 29  | S                                                    | `"3000"`                                | `ok 3000`                                           |
| 30  | S                                                    | `"3050"`                                | `off-step`                                          |
| 31  | S                                                    | `"100"`                                 | `ok 100`（最小かつ刻みの境界）                      |
| 32  | S                                                    | `"0"`                                   | `below-min`（`off-step` ではない。検査順）          |
| 33  | S                                                    | `"45000"`                               | `ok`                                                |
| 34  | S                                                    | `"45100"`                               | `above-max`（刻みは正しいが範囲外。検査順）         |
| 35  | H=`{kind:"integer",min:0,max:360,foldMaxToMin:true}` | `"0"`                                   | `ok 0`                                              |
| 36  | H                                                    | `"360"`                                 | `ok 0`（折り畳み）                                  |
| 37  | H                                                    | `"361"`                                 | `above-max`                                         |
| 38  | H                                                    | `"359"`                                 | `ok 359`                                            |

不変条件 4 本（固定の入力集 60 個前後 × 規則 4 種）:

1. `ok` なら、有限・範囲内・整数規則なら整数・`step` の倍数・`-0` でない。
2. `ok` でなければ、`reason` は定義済みの 6 つのどれかで、例外を投げない。
3. 前後に空白を足しても結果が同じ。
4. `ok` の `value` を `String` にして再度パースすると同じ値になる（境界値で確認）。

### `NumericTextInput` のテスト（18 本）

1. `type="text"` で、integer は `inputMode="numeric"`、decimal は `inputMode="decimal"`。`min` / `max` / `step` 属性が無く、`spinbutton` ロールが無い。
2. 初期表示は `format(value)`。
3. 打鍵では `onCommit` が呼ばれない（`3` → `30` → `300`）。
4. 有効な値は blur で 1 回だけ確定し、バッファが `format(value)` に整う。
5. Enter でも確定する。
6. 未編集の focus → blur は確定しない（`blurUntouched`）。
7. `value=31000.4`、`format` が整数丸めのとき、`31000` と打ち直しても確定しない。
8. 不正（`S` の `3050`）: blur で `aria-invalid="true"`、`role="alert"` の文言、`onCommit` 無し、下書き `3050` を保持、`value` は変わらない。
9. 不正で `onInvalidChange(true)`、有効な確定で `onInvalidChange(false)`。
10. 不正のあと編集すると、アラートと `aria-invalid` が消える（R8）。
11. 不正のあと有効な値を確定すると、アラートが消える。
12. 空で blur: 確定せず、エラーも出ず、バッファが `format(value)` に戻る。
13. 有効な間は、親の `value` の変更でバッファが追従する。
14. 不正の間は、親の `value` が変わっても下書きを上書きしない。
15. Escape でバッファが `format(value)` に戻り、エラーが消える。
16. `onEdit` が打鍵ごとに呼ばれる。
17. `messages` で reason ごとの文言を上書きでき、既定の文言には範囲が入る。
18. アラートが `aria-describedby` で入力欄に結びつく。

### 欄ごとのテスト（`numericFieldSites.test.tsx`、13 本）

1 欄 1 本。各本は、(1) 最小値を打って blur → 確定される、(2) 最小値 -1 → 確定されず不正表示、(3) 最大値 → 確定される、(4) 最大値 +1 → 確定されず不正表示、(5) `1e5` → 確定されない、(6) 空 → 確定されず、表示が保存値へ戻る、を確かめる。確定の観測先は欄ごとに `onUpdate` / `onRouteChange` / `onApplyRoute` / `goAround` / `depart` / context の範囲。境界値は表の規則を**テストに直接書く**（`numericFieldRules` を import しない。import すると規則の書き換えで両方が動いて通ってしまう）。

`flightPlanControl.test.tsx` の追加 4 本（GO AROUND / DEPART × 2）:

- 有効な値を打って Tab を押さず、そのままボタンを押すと、打った値が送られる。
- 不正な値を打ってボタンを押すと、何も送られず、文言が見え、ボタンが無効になる。

`displayRangeSetting.test.tsx` の 2 本: 確定すると context の範囲とバーの幅が変わる。不正のときは範囲もバーの幅も変わらない。

## 既存テストの変更（R7。CI の WEAKEN に対する根拠）

根拠: 欄が `type="text"` になるため、`type="number"` を前提にした問い合わせと型だけが変わる。**これ以外の期待値の変更は禁止**。テストの削除と `skip` も禁止。

| 種類                                       | 内容                                                                                                                                                          | 件数の目安                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 問い合わせ                                 | `getByRole("spinbutton", …)` → `getByRole("textbox", …)`（`AircraftRouteEditor.test.tsx`）                                                                    | 28 行                                                                                  |
| 値の型                                     | `toHaveValue(3050)` → `toHaveValue("3050")` など、number で比べている値を文字列へ（`-100`、`0`、`31000.4`、`REJECTED_ALT` の定数を含む）                      | 約 35 行（`flightPlanControl` 4、`OdGroupSection` 約 14、`AircraftRouteEditor` 約 19） |
| 属性                                       | `toHaveAttribute("step","100")` と `toHaveAttribute("min","0")` を、`toHaveAttribute("type","text")` と `toHaveAttribute("inputmode","numeric")` に置き換える | 12 行（`flightPlanControl` 8、`OdGroupSection` 2、`AircraftRouteEditor` 2）            |
| 削除 1 件（`eslintNoNumberInput.test.ts`） | 「理由つき抑止が通る」（`honors a justified eslint-disable-next-line`）。抑止の逃げ道を無くすので、`allowInlineConfig: false` のテストで置き換える            | 1 本                                                                                   |

`OdGroupSection.test.tsx` の `toHaveValue(31000.4)`（M3 / T7、未編集の小数の巡航高度を保つ）は、`format` を既定の `String` にして表示を変えない（`"31000.4"`）。

## 影響範囲

- **新規**: `Frontend/utility/input/parseNumericText.ts`、`Frontend/utility/input/numericFieldRules.ts`、`Frontend/components/NumericTextInput.tsx`、テスト 4 ファイル。
- **変更**: `displayRangeSetting.tsx`、`flight-plan-setup/InitialPositionEditor.tsx`、`flight-plan-setup/OdGroupSection.tsx`、`flight-plan-setup/AircraftRouteEditor.tsx`、`flightPlanControl.tsx`、既存テスト 4 ファイルと `eslintNoNumberInput.test.ts`、`Frontend/.eslintrc.json`（メッセージだけ）、`Frontend/README.md`、`docs/DEVELOPMENT.md`（1 文だけ: 「`<input type="number">` 禁止と理由なし disable は…」を、禁止は例外なし・入力は `NumericTextInput`、に直す）、`spec/spec.md`（索引に 1 行）、`Frontend/test-utils/commit.ts`（任意: blur / Enter で確定するテスト用の補助）。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Backend/**`
  - `AGENTS.md`
  - `.cursor/**`
  - `.github/**`（`.github/scripts/pr_body_fixtures/pr166.md` の `type="number"` の記述は過去の PR 本文の固定データなので残す）
  - `scripts/**`
  - `docs/**`（上の `docs/DEVELOPMENT.md` の 1 文を除く）
  - `Frontend/app/api/**`、`Frontend/data/**`、`Frontend/public/**`、`aip/**`

### README-TOUCH / CHANGES

- **README-TOUCH**: `Frontend/README.md` を更新する（利用者に見える入力の振る舞いが変わる）。
  1. 「9. 表示範囲設定」の「ビジュアルインジケーター付きの数値入力」と「スピンボタンの非表示」を、「テキスト入力。Enter / フォーカス外で確定。整数 10–4000 km。範囲外は赤字で拒否し、直前の値を保つ」へ。
  2. 新しい節「数値入力欄」: `NumericTextInput` と `numericFieldRules` の説明、空欄は中断、不正は確定しない、矢印・ホイールなし、10 規則の範囲（上の表）。出典が PdM 決定のものはその旨。
  3. ディレクトリ図に `NumericTextInput.tsx` と `utility/input/` を足す。
- **CHANGES**: リポジトリに CHANGES ファイルは無い。GitHub の更新説明（PR のマージ後）に、利用者に見える変更を 3 行（空欄は 0 にならない、範囲外は拒否、矢印・ホイールなし）で書く。未実装のことは書かない。
- `README: 該当なし` は使えない（`check_pr_body.py --diff` が production 変更に README 同伴を要求する）。PR 本文の「関連 spec」に `spec/20261206-numeric-text-input/spec.md` を書く。

## 変異テスト表（18 行）

「戻し方」を入れたとき、書いたテストのどれかが落ちること。PR 本文の「反証テスト」表にそのまま使う。

| #   | 変異（戻し方）                                                   | 場所                                     | 落ちるべきテスト                                                                      |
| --- | ---------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | 空を `empty` にせず `0` として通す                               | `parseNumericText`                       | 表 1・2、不変条件 1、欄ごと（空）13 本                                                |
| 2   | `value < min` を `value <= min` に                               | 同                                       | 表 21（最小の境界）、31                                                               |
| 3   | `value > max` を `value >= max` に                               | 同                                       | 表 23、33                                                                             |
| 4   | 構文を `Number(text)` に戻す（`1e5`・`0x10` が通る）             | 同                                       | 表 6・7・10、欄ごと（`1e5`）13 本                                                     |
| 5   | `trim` を外す                                                    | 同                                       | 表 11・12、不変条件 3                                                                 |
| 6   | 整数規則の `not-integer` 検査を外す                              | 同                                       | 表 13・14                                                                             |
| 7   | `step` 検査を外す、または検査順を範囲より前にする                | 同                                       | 表 30、32、34                                                                         |
| 8   | `-0` をそのまま返す                                              | 同                                       | 表 28、不変条件 1                                                                     |
| 9   | 打鍵ごとに `onCommit` を呼ぶ                                     | `NumericTextInput`                       | 部品 3、`displayRangeSetting` の確定テスト                                            |
| 10  | 不正の blur でも `onCommit(Number(text))` を呼ぶ                 | 同                                       | 部品 8、欄ごと（最小 -1 / 最大 +1）                                                   |
| 11  | 空の blur で `onCommit(0)` を呼ぶ                                | 同                                       | 部品 12、欄ごと（空）13 本                                                            |
| 12  | 未編集の blur でも確定する                                       | 同                                       | 部品 6・7、`InitialPositionEditor` の既存「未編集 blur」                              |
| 13  | 不正の間も親の `value` でバッファを上書きする                    | 同                                       | 部品 14、`AircraftRouteEditor` の既存 T1 / T2 / T2b、`OdGroupSection` の既存 T4 / T4b |
| 14  | 編集してもエラーが消えない                                       | 同                                       | 部品 10、既存 T6 / T6a                                                                |
| 15  | `invalid` でもボタンを無効にしない（GO AROUND / DEPART）         | `flightPlanControl.tsx`                  | `flightPlanControl` の追加 4 本                                                       |
| 16  | `foldMaxToMin` を外す（360 が 360 のまま確定する）               | `numericFieldRules` / `parseNumericText` | 欄ごと（Hdg）、パーサ 360→0                                                           |
| 17  | `type="number"` を 1 か所に戻し、`eslint-disable` で隠す         | いずれかの画面                           | `eslintNoNumberInput.test.ts`（無効化 0 個、`allowInlineConfig: false`）              |
| 18  | `eslint-disable` を `/* eslint-disable */`（ルール名なし）で足す | いずれかの画面                           | 同（ルール名なしも数える）                                                            |

## 実装計画

### Phase 1（1 PR）

1. `parseNumericText` とそのテスト（表 34 行と不変条件）。先にテストを書き、変異テスト（`utility/**`）で Survived 0 を確認する。
2. `numericFieldRules`（10 規則）。
3. `NumericTextInput` とそのテスト 18 本。
4. 5 画面の置き換え。1 画面ごとに、既存テストの「問い合わせ・値の型・属性」だけを直して合格させる。続けて欄ごとのテストを足す。
5. `eslintNoNumberInput.test.ts` と `.eslintrc.json` のメッセージ。13 の抑止行をここで消す。
6. README、`docs/DEVELOPMENT.md`、`spec/spec.md`。Status を Done にする。

## 検証

- [ ] `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`
- [ ] `npm run test:mutation:changed -- --base origin/main`（`utility/**` は Survived / NoCoverage 0。他は報告のみ）
- [ ] `python3 .github/scripts/check_pr_body.py --self-test`、PR 本文の差分ゲート（UNTOUCH / WEAKEN / SPEC-LINK / README）
- [ ] 手動（PdM、ブラウザ）。バックエンドを起動し、サンプルシナリオで:
  1. `/controller` の右パネル「表示範囲」: `250` と打つ → フォーカスを外す → レーダーの縮尺が変わり、`Current: 250km` とバーが変わる。打っている途中（`2`、`25`）では変わらない。空にして外す → 250 に戻る。`5` と `5000` と `1e3` → 赤字、250 のまま。ホイールで値が動かない。
  2. `/flight-plan-setup` の機体の Start state: Lat を `999` → 赤字で拒否、直前の値を保つ。Lon を空にして外す → 元の値に戻り、地図の機体が 0° に飛ばない。Hdg に `360` → 拒否、`359` → 確定。Alt に `60001` → 拒否、`59999` → 確定。GS に `-5`、VS に `15001` → 拒否。Now をドラッグすると、欄が追従する。
  3. 同画面の機体の巡航高度: `3050` → 赤字（100 ft の倍数）、続けて巡航速度を `460` にして外す → 速度だけ保存され、高度は元の値のまま、赤字は残る。高度を打ち直すと赤字が消える。`45100` → 拒否。巡航速度に `0`、`601`、`450.5` → 拒否（以前は無言で戻るか通っていた）。
  4. 同画面の O/D グループ（複数機のシナリオ）: 巡航高度を空にして「Apply same route to all」→ 全機の高度が 0 にならない。巡航速度を空にして Apply → 同じ。`-50`、`700` → 拒否。拒否中に別の O/D を開くと赤字が消える。
  5. `/operator` の GO AROUND / DEPART: 高度に `3050` を打ち、**マウスで** GO AROUND を押す → 何も送られず、赤字、ボタンが無効。`3100` を打って Tab を押さずに押す → `3100` が送られる（ネットワークタブで `climbAltitudeFt: 3100`）。空にして押す → 3000 に戻り、`0` は送られない。`500` と `45100` → 拒否（以前は Backend の 400）。DEPART も同じ。
  6. スクリーンショットを、上の 2・4・5 で撮る（赤字の状態）。

## 未解決事項（Unresolved Questions）

- 巡航高度 45000 / 巡航速度 600 / 開始状態の GS 1500 / VS ±15000 / Alt 60000 は、Backend の既存定数から選んだ PdM 決定で、外部の ATC・機体性能資料は未確認。機種別の範囲（旅客機 42000 / 500 / 1640 など）に絞るかは、機種が欄に結びつく別 spec で決める。
- 全角数字（IME）を半角に直して受けるかは扱わない。今は拒否。
- 機種別の針路範囲や DEPART 任意針路欄の 360 折り畳みは別 spec（開始状態 Hdg のみ本 spec で 360→0）。
- `Frontend/components` に他の数値を受ける `type="text"` 欄（`selectFixMode`、`atisPanel`、`instructionMemo`）がある。これらを `NumericTextInput` へ寄せるのは別 spec。

## 関連ドキュメント

- [20261206-code-rule-checks](../20261206-code-rule-checks/spec.md) — ESLint の禁止と、13 件の抑止の出どころ（#166）
- [20261129-instruction-input-integers](../20261129-instruction-input-integers/spec.md) — 整数パーサの先行例（`parseWholeNumberString`）
- [20261129-altitude-input-100ft](../20261129-altitude-input-100ft/spec.md)、[20261129-rejected-altitude-preserved](../20261129-rejected-altitude-preserved/spec.md) — 100 ft 格子と拒否下書きの保持
- [Frontend README](../../Frontend/README.md)
