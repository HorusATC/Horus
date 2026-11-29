# 高度入力の 100 ft 刻み（管制指示・巡航高度）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261129-display-value-consistency/spec.md](../20261129-display-value-consistency/spec.md)
- **リポジトリ配置**: `spec/20261129-altitude-input-100ft/spec.md`
- **前提 main**: `e89fb8d`（#154 表示値の一貫性 マージ後）
- **API**: 変えない。既存シナリオ・サンプル（VAMOS 出発の開始高度 53 ft を含む）がこれまでどおり読めること。検証は Frontend のみ。

## 概要

Omotenus の高度入力は、いま `type="number"`（復行・出発上昇はテキスト）で 1 ft 単位の値を受け付ける。管制が指示する高度・フライトレベルは 1 ft では出さない。本スライスは、**管制指示および巡航高度としてユーザーが編集する入力**だけを 100 ft 刻みに揃える。入力の `step="100"` に加え、確定時に刻み外を**拒否**する（黙ってスナップしない）。既存の格納値（端数や刻み外）は、#154 と同じく**その欄を編集するまで保持**する。開始高度・公示制約の表示・シナリオ JSON の取り込み・バックエンドは変えない。

## 背景・課題

### 一次資料（100 ft の粒度）

ICAO *Manual of Radiotelephony* (Doc 9432), 4th edition, 2007, §2.4.3 は、高度・雲高・視程・RVR のうち「整百・整千を含む数」の送信方法を定め、高度の例はすべて 100 ft の倍数である。

- 800 → “eight hundred”
- 3 400 → “three thousand four hundred”
- 12 000 → “one two thousand”

同書 §2.4.2 のフライトレベル例は、FL が百フィート単位の番号であることと一致する（FL 180 → “flight level one eight zero”、FL 200 → “flight level two zero zero”）。Foreword は、これらの用語が Annex 10 Volume II および PANS-ATM (Doc 4444) の用語例であると述べる。

この出典は「高度指示は 1 ft では出さず、100 ft（FL の番号）の格子に乗る」ことの根拠になる。一方、例には 3 400 があり、垂直間隔の 1 000 ft（Doc 4444 の VSM）より細かい指示を排除しない。日本のトランジション（14 000 ft / FL140）や公示制約（例: VAMOS VA 700 ft）も、この 100 ft 格子に乗る。本スライスは運用使用を主張しない（シミュレータである）。

Annex 10 の項番や、Doc 4444 に「指示は必ず 100 ft 刻み」と書いた条文は、入手できたテキストからは確認できなかったため引用しない。

### 現状（main `e89fb8d`）

Omotenus を読んだ高度入力と、隣接する非入力の一覧。

| 場所 | コンポーネント / 経路 | 現状 | 本スライス |
|---|---|---|---|
| Instruction memo の Altitude | `components/instructionMemo.tsx`（Controller。RECORD は `POST` 管制クリアランス。0 はその軸を記録しない） | `type="number"`、`step` なし。表示・現在値コピーは #154 で整フィート。RECORD は `Math.round` するだけ | **刻みを強制。** 現行実装は `type="text" inputMode="numeric"` で生文字列を保持し、RECORD 時に 100 の倍数でなければ拒否して API を送らない。ArrowUp / ArrowDown は `utility/display/instructionFieldStepper.ts` が HTML `step="100" min={0}` と同じ lattice snap を再現する（on-step は ±100、off-step は押した方向の次の百へ。例: 3050↑→3100、3050↓→3000、空欄↑→100、0↓→0）。0 は倍数なので「この軸をスキップ」の既定は維持。航空機選択時や「Refresh inputs from current」は実測の整フィート（11654 など刻み外もあり得る）を欄に出してよい。それは確定ではない。Current state の読み取り専用表示は #154 のまま |
| パイロット EXECUTE の Altitude | `components/controlAircraft.tsx`（Operator） | `type="number"`、`step` なし。選択時は `radarCanvas.tsx` が整フィートで埋める | **刻みを強制。** 現行実装は `type="text" inputMode="numeric"` で生文字列を保持し、EXECUTE 時に拒否する。ArrowUp / ArrowDown は HTML `step="100" min={0}` と同じ lattice snap（on-step ±100、off-step は方向の次の百。空欄↑→100、0↓→0） |
| パイロット CONFIRM の Altitude | `components/inputInfoArea.tsx`（`InputAircraftInfo`。ページには載っていないが、`controlAircraftApply.test.tsx` で EXECUTE 系と同じ系統としてテストされている） | 同上（`parseInt`） | **刻みを強制。** controlAircraft と同じ規則（系統を分岐させない） |
| GO AROUND 上昇高度 | `components/flightPlanControl.tsx`（既定 `"3000"`、`placeholder="Climb altitude ft"`、`inputMode="numeric"` のテキスト） | 有限数なら送る。バックエンドは 1000–45000 かつ現在高度+500 ft | **刻みを強制。** `type="number"` `step="100"` に揃え、ボタン確定時に拒否 |
| DEPART 上昇高度 | 同上（既定 `"3000"`。開始位置の標高+35 ft とは別欄） | 同上（開始高度+500 ft） | **刻みを強制。** GO AROUND と同じ |
| 機ごとの巡航高度 | `components/flight-plan-setup/AircraftRouteEditor.tsx` | `type="number"`。#154 の `resolveCruiseAltitude` は、表示が元値の整フィート表示と同一なら元値を保存しない | **刻みを強制。** `step="100"`。確定（blur / 経路適用）で、**新たに入力した値**が刻み外なら拒否し、保存しない。表示だけが整フィートに見える未編集の元値は #154 どおり保持（元が 31000.4 でも 3050 でも） |
| O/D グループの巡航高度 | `components/flight-plan-setup/OdGroupSection.tsx`（既定 35000） | `type="number"`、`step` なし。Apply でグループへ書く | **刻みを強制。** `step="100"`。グループへ書く確定で拒否 |
| 開始高度 Alt (ft) | `components/flight-plan-setup/InitialPositionEditor.tsx`（`utility/flightPlanSetup/initialPositionForm.ts`） | `type="number"`（緯度経度は `step="any"`）。#154 で整フィート表示。元値は編集するまで保持 | **強制しない。** 開始高度は機体の初期状態であり、管制指示ではない。VAMOS 出発サンプルは物理進入端の標高+35 ft として **53 ft** を持つ |
| 経路の制約高度 | `components/flightPlanDisplay.tsx` | 表示のみ（#154 で整フィート）。入力欄はない | **対象外（入力がない）。** 公示カタログも書き換えない |
| SID/STAR 割当の `cruiseAltitude` | `components/procedureAssignControl.tsx` | 入力なし。割当リクエストに **10000** をハードコード | **対象外（入力がない）。** 既に 100 の倍数。本スライスで入力欄は足さない |
| シナリオ JSON 取り込み | `FlightPlanSetupActionBar` の Import、トップの JSON アップロード、`loadScenarioAndStart` | パースしてそのまま載せる | **強制しない。** 刻み外でも読み、書き換えない（53 ft の出発サンプルと、研究用の既存シナリオを壊さない） |

パイロット／管制メモの高度以外（地速・針路）、データブロックと管制メモ行の FL 百表示は本スライスの対象外。

### バックエンド（現状、変更しない）

任意の整数（範囲付き）を受け付ける。100 ft 剰余の検証はない。

- `ControlAircraftDto.instructedAltitude`: `@Min(0) int`（管制クリアランスも同形）
- `FlightPlanDto.cruiseAltitude`: `@NotNull Integer`
- `InitialPositionDto.altitude`: `@NotNull Integer`（53 を受け付ける。ここを 100 の倍数にすると出発サンプルが壊れる）
- `GoAroundRequestDto` / `DepartRequestDto` / `ScenarioDepartDto` の `climbAltitudeFt`: `@Min(1000) @Max(45000)` と、開始／現在高度+500 ft。3050 も通る

Frontend だけに刻みを置く。API の契約を変えず、既存クライアントとサンプルを互換のままにする。バックエンドへ剰余検証を足す強い理由（安全上のサーバー側不変条件など）はない。

### サンプルデータの 100 ft 検査

シナリオ／テストデータ JSON の `cruiseAltitude`・`initialPosition.altitude`・経路点高度・上昇高度を走査した。

**100 の倍数でない値（ユーザー向けサンプル）は次だけ。**

- `Frontend/data/quickstart-departure-sample.json` の `aircraft[0].initialPosition.altitude` = **53**
- 同内容の `Backend/docs/test-data/quickstart-departure-sample.json` も **53**

これは DEPART 配置（カタログ物理進入端、標高+35 ft）であり、管制指示ではない。本スライスでサンプルは書き換えない。

その他の既定・公開サンプル（到着 5 機、Haneda template、open-vector、tokyo-approach、spawn / assign / scenario-load-minimal）の巡航・開始高度はすべて 100 の倍数（例: 14000 / 15000 / 9000 / 31000 / 35000、GO AROUND・DEPART 既定 3000）。`aip/rjtt-sid-star-20261101.json` と `aip/slice3-20261101.json` の公示高度も 100 の倍数だった。`aip/altitude-constraint-sweep.json` には計算上の非整数フィートが多いが、指示入力ではなく到達判定の走査結果なので対象外（書き換えない）。

### 課題

研究者が 3050 ft や 11654 ft を指示・巡航として確定できる。ATC の出し方と合わず、#154 で整フィートにしたあとも 1 ft 単位の入力が残っている。

### なぜ今か

#154 で表示は整フィートになったが、入力の粒度は未着手。ユーザーからの指摘（管制は 1 ft の高度を出さない）に、表示ルールを壊さず答えられる。

---

## 方針

### 決定方針

1. **対象は「管制指示または巡航高度としてユーザーが確定する入力」に限る。** 上表の Instruction memo、ControlAircraft、InputAircraftInfo、GO AROUND / DEPART 上昇、AircraftRouteEditor 巡航、OdGroupSection 巡航。開始高度・制約表示・JSON 取り込み・ハードコードの割当クルーズ・バックエンドは変えない。
2. **100 ft 刻みの UI と確定時バリデーションを両立する。** number 入力の欄は `step="100"` を使う。instruction 系 3 欄は `type="text" inputMode="numeric"` に替わったので、ArrowUp / ArrowDown を utility で処理し、高度は HTML `step="100" min={0}` と同じ lattice snap を再現する（on-step は ±100、off-step は押した方向の次の 100 倍数へ。空欄↑→100、ArrowDown は 0 で停止）。手入力の刻み外は、ブラウザの UI だけに頼らず、確定処理で拒否する。
3. **刻み外は拒否し、スナップしない。** 3050 を 3000 や 3100 に黙って寄せると、指示が 50 ft 以上変わることに気づきにくい。拒否し、短いメッセージを出し（既存の英語エラーに合わせる。例: `Altitude must be a multiple of 100 ft`）、API / シナリオ保存には書かない。無効な入力は欄に残して修正できるようにしてよい。直前の確定済み（格納）値は変えない。
4. **#154 の保持規則を維持する。** 格納値が端数または刻み外でも、その欄を編集しなければ保持する。巡航高度は、バッファが `formatDisplayWholeNumber(original)` と同一なら `original` を書く（`resolveCruiseAltitude` の既存枝）。開始高度の保持テスト（例: 30999.6）は、開始高度を対象外とするためそのまま通る。
5. **実測のコピーは確定ではない。** Instruction memo の現在値コピーや、機体選択でパイロット入力に入る整フィート実測が刻み外でも、欄に出してよい。RECORD / EXECUTE / CONFIRM で拒否する。Existing の `instructionMemo.test.tsx` は、`11653.5` を RECORD して整フィート表示することを固定している。本スライスではそのケースを「RECORD は拒否、API なし」に更新する（Current state の整フィート表示テストは残す）。
6. **共通判定を一つに置く。** 有限で、かつ 100 の倍数（`0` を含む。整数として扱う。`31000.4` は不可）。コンポーネントに剰余判定を散らさない。
7. **バックエンドとサンプル JSON は変えない。**

### 検討した他案

| 案 | 判断 |
|---|---|
| A. Frontend の指示・巡航入力だけ `step` + 確定時拒否。開始高度・取り込み・API は維持（採用） | サンプル 53 ft と既存シナリオを壊さない。表示の #154 とも両立する |
| B. 刻み外を最寄りの 100 ft にスナップする | 指示がユーザーの意図とずれる。却下 |
| C. 開始高度にも 100 ft を強制する | VAMOS 出発の 53 ft と、任意の幾何学的初期位置を壊す。却下 |
| D. JSON 取り込み時に拒否またはスナップする | 既存シナリオと 53 ft サンプルが読めなくなる。却下 |
| E. バックエンド DTO にも 100 の倍数を要求する | 出発開始高度と、範囲内の任意整数を送る既存クライアントを壊す。強い不変条件もない。却下 |
| F. 入力を FL 番号（百フィート）だけにする | 14 000 ft 未満の指示（3000、7000 など）と既存の ft 欄を壊す。範囲外 |

### トレードオフ

指示の入力は ATC の出し方に近づく。実測高度をメモ欄にコピーしただけでは RECORD できず、100 の倍数に直す一手が増える（意図した教育的制約）。開始高度と取り込みは 1 ft のままなので、シナリオ作者は幾何学的な 53 ft を引き続き使える。API は緩いままなので、刻みは UI 契約である。

---

## 完了条件

1. **対象の各入力**（Instruction memo、ControlAircraft、InputAircraftInfo、GO AROUND 上昇、DEPART 上昇、AircraftRouteEditor 巡航、OdGroupSection 巡航）が 100 ft 刻みの UI を持ち、**3000 など 100 の倍数は確定でき**、API / 保存にその値が出る。instruction 系 3 欄は `step` 属性ではなく ArrowUp / ArrowDown の lattice snap（on-step ±100、off-step は方向の次の百）でこれを満たす。
2. **同じ各入力で、3050 や 11653.5 など刻み外は確定できない。** メッセージが出る。API / `onApplyRoute` / グループ適用は呼ばれない。直前の格納値は変わらない。
3. **未編集の元値は保持する。** 巡航高度に端数（例: 31000.4）や刻み外の格納値があるとき、表示だけ触って確定しても元値が残る（#154）。Instruction memo の Current state は引き続き整フィート表示（実測の刻み外を読み取り専用で出してよい）。
4. **開始高度は 100 ft 制約を付けない。** 53 を表示・保存できる。ユーザーが 54 や 30999 を入力しても拒否しない（既存の有限・正の規則は維持）。
5. **シナリオ JSON 取り込みは値を書き換えない。** 出発サンプルの 53 がそのまま載る。サンプル JSON 自体は変更しない。
6. **バックエンドのバリデーションと API の意味は変えない。** この目的で Backend のテスト差分を出さない。
7. **Frontend README**（必要ならルート README）に、指示・巡航高度入力が 100 ft 刻みであること、開始高度と JSON 取り込みは書き換えないこと、VAMOS サンプルの 53 ft はそのままであることを書く。
8. **Frontend の typecheck / lint / format / jest / build が通る。** CI（Detect / Backend / Frontend / Docker Compose）が通る。

ミューテーションで落ちること:

- **M1**: 対象入力から `step="100"` を外す、または確定時の 100 倍数チェックを外す → 条件 1–2 のテストが失敗する。
- **M2**: 刻み外を最寄り 100 ft に書いてしまう（拒否しない） → 条件 2 のテストが失敗する。
- **M3**: 巡航高度の未編集元値（端数）を 100 の倍数に書き換える → 条件 3（#154）のテストが失敗する。
- **M4**: 開始高度に 100 ft 拒否を足す → 条件 4（53 の保持・保存）のテストが失敗する。

## 影響範囲

- **変えるもの**: 上表で「刻みを強制」としたコンポーネントと、共通の 100 ft 判定ヘルパ、それぞれのコンポーネントテスト（既存の `instructionMemo.test.tsx` の `11653.5` RECORD ケースを含む）、Frontend README、本 spec。
- **変えないもの**: Backend と API、シミュレーション、開始高度の意味、公示制約カタログ、既定サンプル JSON、データブロック / 管制メモの FL 規約、#154 の整フィート表示。
- **README**: `Frontend/README.md`（該当を書いている場合はルート README も）。

## 範囲外

- 地速・針路の刻み。
- データブロック / 管制メモ行の FL 百表示の変更。
- 公示制約の編集 UI の新設、カタログ値の書き換え。
- DEPART 配置の標高+35 ft 幾何、MSAW、STCA。
- バックエンドでの 100 ft 検証。
- 運用使用の主張。

## 実装計画

1. 100 ft 判定の純関数（とテスト）を Frontend に置く。
2. 対象入力に `step="100"` と確定時拒否（短いメッセージ、書き込みなし）を付ける。巡航は #154 の `resolveCruiseAltitude` 保持枝を先に通す。
3. 各コンポーネントテストを拡張する。GO AROUND / DEPART は既存の +500 ft メッセージより前に刻みを見てよい（3050 は倍数でないので送らない）。
4. README を更新する。Backend は触らない。

## 検証

Frontend の当該コンポーネント／純関数テスト、lint / format / jest / build、CI。ブラウザでは、巡航・メモ・パイロット・復行／出発上昇で 3000 が通り 3050 が拒否されること、VAMOS 出発サンプルの開始 53 ft が取り込めて編集なしで残ること、未編集の端数巡航が保持されることを目視する。

## 未解決事項

なし。拒否と対象範囲は上で固定する。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-display-value-consistency/spec.md](../20261129-display-value-consistency/spec.md)
- ICAO, *Manual of Radiotelephony* (Doc 9432), 4th edition, 2007, §§2.4.2–2.4.3
