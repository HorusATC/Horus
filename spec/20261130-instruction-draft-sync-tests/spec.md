# 指示入力の拒否ドラフト保持と props 同期をテストで固定する

## メタデータ

- **Status**: Implemented
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-30
- **関連**: [spec/20261129-instruction-input-integers/spec.md](../20261129-instruction-input-integers/spec.md)、[spec/20261129-rejected-altitude-preserved/spec.md](../20261129-rejected-altitude-preserved/spec.md)、[spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- **リポジトリ配置**: `spec/20261130-instruction-draft-sync-tests/spec.md`
- **前提 main**: `e5e9987`（#158 指示入力は十進整数のみ マージ後）。下記行番号はこの commit のもので、#158 head の生存変異行と一致する。
- **API**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空。検証は Frontend のコンポーネントテスト（と、任意のプレースホルダ修正）のみ。

## 概要

#158 は Instruction memo（`instructionMemo.tsx`）、Operator の `ControlAircraft`、未マウントの `InputAircraftInfo`（`inputInfoArea.tsx`）に、拒否した下書きを残す保護フラグと、同じ機体の新しい props / 位置取得へ追従する効果を足した。整数の受け入れ規則と矢印キーはテストがあるが、この同期ロジックの多くは Stryker に生き残っている。とくに `Object.keys(next).length === 0` を常に偽にすると、ユーザーが送信せずにすべてのエラーを編集で消したあと、欄が新しい機体データに追従しなくなる。既存テストは落ちない。本スライスは、**いつ追従し、いつ拒否ドラフトを残し、いつエラーが消えるか**を観測可能な振る舞いで固定し、生存変異を殺すか、同等だと証拠付きで示す。整数規則も API も変えない。プレースホルダ `"0"` が空欄拒否と食い違う点だけ、小さな正直な修正として含めてよい。

**見つかったバグ**:
1. **（r1）** 機体切替時に Current state を消していなかった（短すぎる callsign のときだけ `null`）。切替直後も前機の Current state と Refresh が残るため、拒否 RECORD のあと Refresh すると前機の実測が新機の下書きへコピーされ得る。callsign 効果の先頭で常に Current state を消す（T-M4）。
2. **（r2）** 切替前に飛んだ 3 秒間隔の位置取得が、切替後に返ってきても `setCurrentState` していた。新機の Current / Refresh が前機の値に戻る。初回取得と同じ `cancelled` フラグで、切替・アンマウント後の結果を捨てる（T-M5）。1 PR。

## 背景・課題

### 現状（main `e5e9987`、コードで確認）

3 コンポーネントとも `rejectedDraftRef`（初期 `false`）で保護する。拒否した確定（RECORD / EXECUTE / CONFIRM）で `true` にする。保護中は、同じ機体への新しい入力源で下書きを上書きしない。

**パイロット指示**（`Frontend/components/controlAircraft.tsx`、`inputInfoArea.tsx`。後者は app に未マウントだが、既存どおり両方テストする）

| 確認した振る舞い | ControlAircraft | InputAircraftInfo |
|---|---|---|
| 機体切替（`callsign` が変わる）では、保護を下ろし、エラーを消し、`instructedVector` から下書きを入れる | :33–37 | :31–35 |
| 同じ機体で保護が下りているときだけ、新しい `instructedVector` に追従する | :39–41 | :37–39 |
| エラーのある欄を編集すると、その欄のメッセージだけ消す。残エラーが 0 件なら保護を下ろす（再検証は次の確定までしない） | :44–56 | :42–54 |
| エラーの無い欄の編集は、エラー state の参照をそのまま返す | :46–48 | :44–46 |
| 確定拒否で保護を上げ、成功（API `ok` かつ callsign あり）で下ろす | :84–87, :96–97 | :81–84, :89–90 |

入力源はコンテキストの `instructedVector`。`useEffect` の依存は `[callsign, instructedVector]`。

**Instruction memo**（`Frontend/components/instructionMemo.tsx`、Controller）

| 確認した振る舞い | 位置 |
|---|---|
| 入力源は `GET /api/aircraft/location/all` の実測（`memoEntryFromLocation`）。`instructedVector` ではない | callsign 効果・3 秒間隔の両経路 |
| `callsign` 効果の先頭で、エラーと RECORD エラーを消し、保護を下ろし、**Current state も消す**。短すぎる / 無い callsign なら空下書き。取得完了時は `cancelled` なら捨てる | callsign 効果（Current state クリアと cancel は本スライス） |
| 非同期の位置取得が返ったとき、保護が下りていれば下書きへコピーする。Current state の更新は保護と独立。`cancelled` なら何もしない | 初回取得完了 |
| 3 秒間隔は Current state だけを更新し、下書きは触らない。**切替で effect cleanup が `cancelled=true` にし、飛行中の間隔 fetch 結果は捨てる**（初回取得と同じ） | 3 秒間隔 effect |
| 「Refresh inputs from current」は Current state を下書きへコピーし、エラーを消し、保護を下ろす | Refresh ハンドラ |
| 欄の編集はパイロットと同じ（該当欄のエラーを消し、残 0 件なら保護を下ろす） | :130–143 |
| RECORD 拒否で保護を上げ、POST 成功で下ろす | :172–175, :190 |

既存テスト（`instructionMemo.test.tsx` T8）の「same-callsign-rerender」は親を再描画するだけで、`[callsign, applyEntryToDrafts]` の効果は再実行されない。したがって拒否中に**遅延中の位置取得が完了する**経路（:104）は、まだ固定されていない。

### 課題（Problem Statement）

#158 head（行番号は main でも同じ）の変更行生存変異:

- `Frontend/components/controlAircraft.tsx:27,46,52-53`
- `Frontend/components/inputInfoArea.tsx:25,44,49-50`
- `Frontend/components/instructionMemo.tsx:70,104,126,133-139,174,190`

具体的な穴: `:52–53` / `:49–50` / `:138–139` の `Object.keys(next).length === 0` を常に偽にすると、拒否のあとユーザーが送信せずにすべてのエラーを編集で消しても、保護が下りない。その後に来る新しい `instructedVector`（パイロット）や、遅延していた位置取得（メモ）を欄が追従しない。既存の T8 はエラーを消す前に props を更新する。T8b は一度も拒否しない。2 欄拒否のうち 1 欄だけ直すテストは、残エラーがあるので条件本体に入らない。メモの T7 はメッセージが消えることだけを見て、その後の追従を見ない。

既存テストが足りているもの: パイロットの「拒否中は同じ機体の新しい vector を無視し、機体切替でリセット」（T8）、拒否していないときの追従（T8b）、2 エラーのうち 1 つだけ直したあとも残りの拒否ドラフトが残ること。整数規則・格子・矢印キー（#158）は本スライスの対象外で、弱めない（R7）。

### なぜ今か

#158 の r4 レビューで、新しく足した保護・同期のテスト不足が残課題になった。コンポーネント配下は変異ゲートが報告のみでも、生存している同期分岐を放置すると、保護の下ろし忘れや、遅延 fetch による上書きが再発しても CI が気づかない。#157 の巡航高度保持とは画面が違うが、「拒否中の入力は無関係な更新で消さない」は同じ考えで、こちらはまだテストが穴になっている。

任意で含める小さな食い違い: 3 欄とも `placeholder="0"` がある一方、#158 は**空欄を 0 に化けず拒否**する。空の欄が 0 に見える。振る舞いそのもの（空欄拒否、明示的な `"0"` の意味）は変えない。

---

## 方針

### 決定方針

1. **本スライスの本業はテストである。** 同期・保護・エラー寿命の観測可能な振る舞いを、コンポーネント経由（RTL + `userEvent`）のテストで固定する。ヘルパや ref を直接触らない。既存の T8 / T8b / 部分編集テストは残し、弱めない。バグが見つかったときだけ本番コードを直す（下記 7 のプレースホルダ、および機体切替時の Current state クリア漏れ）。
2. **追従するとき（保護が下りている）。**
   - **パイロット**: 同じ `callsign` のまま `instructedVector` が新しい値になったとき、3 欄ともその値の文字列になる。
   - **メモ**: `callsign` 効果が出した位置取得が返ったとき、3 欄とも実測の整フィート / 整数 kt・° になる。Current state の表示も同じ値になる。
   - 保護が下りる条件: まだ拒否していない。または、拒否したあと**すべての**欄エラーが、その欄の編集で消えた（送信はまだしない）。または、機体切替。または、メモの「Refresh inputs from current」。または、確定が通ったあと（既存の成功テストを維持。成功時の `rejectedDraftRef = false` は下記のとおり孤立変異では同等になり得る）。
3. **拒否ドラフトを残すとき（保護が上がっている）。** 確定が形式・範囲・高度格子のいずれかで拒否されたあと、同じ機体への新しい入力源が来ても、下書きと残っているエラーは残る。複数欄が拒否で、その一部だけを編集した場合も、まだエラーのある欄（と、すでに直した欄の下書き）は新しい入力源で上書きしない。
4. **エラーが消えるとき。** その欄を編集したとき（値がまだ不正でも、次の確定まで再検証しない）。機体切替。確定がパースに成功したとき。メモでは「Refresh inputs from current」と、成功した RECORD。他欄の編集や、同じ機体の props / 位置更新だけでは消さない。
5. **ピンするリテラル（パイロット、両コンポーネント）。** 初期 `instructedVector` は `{ altitude: 3000, groundSpeed: 250, heading: 90 }`。拒否する高度は `"1e3"`（メッセージ `Enter a whole number`、POST / `controlAircraft` なし）。送信せずに直す値は `"4000"`（100 ft 格子を満たし、初期値とも次の値とも違う）。その後に親が渡す新しい vector は `{ altitude: 35000, groundSpeed: 300, heading: 180 }`。2 エラー経路は高度 `"1e3"` と速度 `"abc"`、高度だけ `"3000"` に直し、同じ新しい vector を渡す。切替先は callsign `ANA456`、vector `{ altitude: 20000, groundSpeed: 220, heading: 45 }`。
6. **ピンするリテラル（メモ）。** 位置取得は **deferred Promise** にする（`render` 後すぐには resolve しない）。callsign `JAL123`、取得前の 3 欄は空。取得前に高度 `"1e3"`、速度 `"250"`、針路 `"90"` を入れて RECORD（POST なし、高度に `Enter a whole number`）。取得結果は高度 `10000`、地速 `200`、針路 `180`（はじめから整数。`toDisplayWholeNumber` の揺れを避ける）。Current state は `10000ft / 200kts / 180°`。保護中なら下書きは `"1e3"` / `"250"` / `"90"` のまま。すべてのエラーを消してから resolve する場合は、RECORD のあと高度を `"3000"` に直してから取得を完了させ、下書きは `"10000"` / `"200"` / `"180"` になる。
7. **プレースホルダ `"0"`（任意、小さいなら含める）。** 最小の正直な修正は、3 コンポーネントの高度・速度・針路から `placeholder="0"` を外すこと。空欄は空に見える。ヒント用の数字プレースホルダ（`"0"` や `"000"`）は置かない。空欄拒否と、明示的な `"0"` の意味（メモは軸スキップ、パイロットは 0 の指令）は #158 のまま。`Frontend/README.md` の指示メモと Operator 指示の段落に、「空欄は空に見え、プレースホルダに 0 は出さない」と書く。ルート README はプレースホルダを述べていないので、空欄拒否の文言だけでよい。
8. **API・パーサ・矢印キー・#154 / #155 / #157 は変えない。**

### 観測できる受け入れ（テストケース）

テストはユーザー操作として書く。パイロットは `controlAircraftApply.test.tsx` のステートフル・ハーネス（既存 T8 と同じく、ボタンで `instructedVector` / callsign を変える）を `InputAircraftInfo` と `ControlAircraft` の `it.each` で共有する。メモは fetch を deferred にしたハーネスを `instructionMemo.test.tsx` に足す。新しい操作は `userEvent`（type / click / clear）。

| ID | 操作と期待（リテラル） | 殺す変異 / 役割 |
|---|---|---|
| T-P1 | パイロット: `3000/250/90` を表示 → 高度を `"1e3"` にして EXECUTE / CONFIRM → `Enter a whole number`、API なし → 同じ機体の vector を `35000/300/180` に更新 → 欄は `"1e3"` / `"250"` / `"90"`、メッセージは残る。続けて `ANA456` / `20000/220/45` に切替 → メッセージは消え、欄は `"20000"` / `"220"` / `"45"` | 既存 T8 を維持。保護の上げと、切替でのリセット |
| T-P2 | パイロット: 一度も拒否せず、vector を `35000/300/180` に更新 → 3 欄とも追従する | 既存 T8b を維持 |
| T-P3 | パイロット: 高度 `"1e3"` と速度 `"abc"` で拒否（メッセージ 2 件）→ 高度だけ `"3000"` → vector を `35000/300/180` に更新 → 速度は `"abc"`、高度は `"3000"`（35000 にしない）、メッセージは 1 件 | 既存の部分編集テストを維持。残エラーがあるあいだは保護したまま |
| T-P4 | パイロット: 高度 `"1e3"` で拒否 → 送信せず高度を `"4000"` にする（メッセージが消える）→ 同じ機体の vector を `35000/300/180` に更新 → 欄は `"35000"` / `"300"` / `"180"`（`"4000"` のまま残さない） | **新規。** `:52–53` / `:49–50` の `Object.keys(next).length === 0` を常に偽にすると落ちる。最後のエラーを消した時点で保護が下り、次の props に追従する（直したばかりの `"4000"` は上書きされる。これが意図であり、バグではない） |
| T-M1 | メモ: deferred 取得の完了前に `"1e3"` / `"250"` / `"90"` で RECORD 拒否 → その後に `10000/200/180` を resolve → 下書きは `"1e3"` / `"250"` / `"90"`、メッセージは残る。Current state だけ `10000ft / 200kts / 180°` になる | **新規。** `:174` を外す、または `:104` を常にコピーする、と落ちる。既存 T8 の再描画ではこの経路に入らない |
| T-M2 | メモ: T-M1 と同じく拒否したあと、resolve 前に高度を `"3000"` にしてメッセージを消す → 取得を完了 → 下書きは `"10000"` / `"200"` / `"180"` | **新規。** メモの `:138–139`（残エラー 0 で保護を下ろす）を常に偽にすると落ちる |
| T-M3 | メモ: 初回位置取得を deferred（完了時 `10000/200/180`）。3 秒間隔が先に Current state を `12000/220/45` にする → `"1e3"`/`"250"`/`"90"` で RECORD 拒否 → Refresh → 欄は `"12000"`/`"220"`/`"45"` → 初回取得を resolve → 欄は `"10000"`/`"200"`/`"180"` | **新規。** `:126` の Refresh 保護下ろしを外すと、初回取得後も欄が `"12000"` のまま |
| T-M4 | メモ: `JAL123` で Current state `15000/270/191` → 高度 `"1e3"` で RECORD 拒否 → `ANA456` に切替（新取得は deferred）→ Current state / Refresh は消え、前機の `15000ft / 270kts / 191°` は出ない → 新取得 `20000/220/45` を resolve → Current state と欄がその値 | **新規。** 切替時に Current state を消さないと落ちる |
| T-M5 | メモ: `JAL123` 初期取得 `15000/270/191` → fake timers で 3 秒間隔を発火し前機の間隔 fetch を hold → `ANA456` に切替して `20000/220/45` → hold していた前機間隔 fetch を resolve → Current は `20000ft / 220kts / 45°` のまま（`15000ft…` に戻らない）→ Refresh しても欄は `"20000"`/`"220"`/`"45"` | **新規。** 間隔 path の `if (cancelled) return` を外すと落ちる（r2 で見つかったバグ） |
| T-M6 | メモ: 既存の機体切替、Refresh でエラーと下書きをリセット、拒否していない Refresh の追従、成功でエラーが消えるテストは維持する | 既存 T8 切替 / T8b / Refresh / T7 成功 |
| T-PH | プレースホルダ修正を含めるとき: 3 コンポーネントで、空の高度欄は `placeholder="0"` を持たない。空欄のまま確定すると、従来どおり拒否される（0 としては送らない） | `"0"` プレースホルダを戻すと落ちる |

T-P4 の補足: 最後のエラー欄を、まだ不正な `"1e4"` に直しただけでも、現在のコードはメッセージを消し保護を下ろす。必須ケースは格子を満たす `"4000"` でよい。`"1e4"` まで足すかは任意（足すなら、その後の vector 更新で `"35000"` になることを見る）。

### 生存変異の対応（main `e5e9987`）

| 位置 | コード | 判断 |
|---|---|---|
| `controlAircraft.tsx:52-53`、`inputInfoArea.tsx:49-50`、`instructionMemo.tsx:138-139` | 残エラー 0 件なら `rejectedDraftRef.current = false` | **殺す。** T-P4（パイロット）、T-M2（メモ）。これが本スライスの主穴 |
| `instructionMemo.tsx:104` | 位置取得完了時、保護中なら下書きをコピーしない | **殺す。** T-M1（常にコピーする変異）。常にスキップする変異は、初回ロードで欄が `10000` にならない既存テストで既に死ぬ |
| `instructionMemo.tsx:174` | RECORD 拒否で保護を上げる | **殺す。** T-M1。既存の same-callsign-rerender では fetch が再発行されないため、この行を外しても落ちない |
| `controlAircraft.tsx:46`、`inputInfoArea.tsx:44`、`instructionMemo.tsx:133-134` | `prev[key] === undefined` なら同じオブジェクトを返す | **同等。** `InstructionFieldErrors` に入るキーはメッセージがある欄だけ。欠けているキーを `delete` しても `Object.keys` は変わらず、保護フラグの上げ下ろしは変わらない。早期 return は参照の安定化だけ。表示値のテストでは「いつも浅いコピーを返す」変異は殺せない。消さなくてよい |
| `controlAircraft.tsx:27`、`inputInfoArea.tsx:25`、`instructionMemo.tsx:70` | `useRef(false)` | **同等。** パイロットは最初の本当の `callsign` 変更で `:34` / `:32` が必ず `false` を書く。メモは `callsign` 効果の先頭 `:92` が同期的に `false` を書く。初期値を `true` にしても、最初の効果のあとに観測できない。初期化は残す |
| `instructionMemo.tsx:126` | Refresh で保護を下ろす | **殺す。** 3 秒間隔の `refreshCurrentDisplay` が、callsign 効果の初回位置取得より先に Current state を埋められる。拒否 RECORD のあと Refresh すると下書きは間隔側の値になり、`:126` が保護を下ろすので遅延していた初回取得が欄を上書きする。`:126` を外すと保護が残ったまま初回取得を無視し、欄が間隔側の値のままになる（T-M3。例: 間隔 12000 → Refresh 後、初回 10000 に追従するか否か）。「Refresh が出る＝初回取得済み」という前提はタイマーと遅延 fetch を無視しており誤り（self-check 23） |
| `instructionMemo.tsx:190`、パイロットの成功時 `rejectedDraftRef.current = false`（`controlAircraft.tsx:97`、`inputInfoArea.tsx:90`。#158 の生存リストにはメモ :190 のみ） | 成功で保護を下ろす | **同等（孤立変異）。** 成功する確定は、未拒否か、最後のエラー欄を既に編集したあとに限る。その編集が既に保護を下ろしている。行は残す。既存の「成功後に props へ追従」テストは維持する |

同等と書いた行を「未使用」として消さない。PR 本文の変異トリアージに、この表と同じ証拠を書く。

### 検討した他案

| 案 | 判断 |
|---|---|
| A. 振る舞いを変えず、穴になっている同期経路のテストを足す。プレースホルダだけ小さな正直な修正（採用） | #158 の意図を固定する。レビュー残課題に直接応える |
| B. 最後のエラーを消したあとも、次の確定または機体切替まで保護したままにする | 直した `"4000"` は残るが、#158 のコードと逆。本スライスは「テスト不足」であり、この仕様変更ではない。やるなら別 PR |
| C. メモの 3 秒間隔でも、保護が下りていれば下書きを実測で更新する | 現行は Current state だけ。追従の定義が変わる。やらない |
| D. プレースホルダを `"integer"` などの文言に変える | コピーが増える。空欄を空のままにする方が小さい |
| E. プレースホルダをこの PR で触らない | 可。ただし空欄拒否との食い違いは残る。含めるなら D より削除 |

### トレードオフ

T-P4 / T-M2 は、「送信せずに直し切ったあとの未送信ドラフト」が、次の props / 遅延 fetch で上書きされることを固定する。これは今の実装の意図であり、上書きされないよう本番コードを変えない。プレースホルダを外すと、空欄と明示的な 0 は見た目で区別できる。矢印キーの「空欄から ArrowUp」は #158 のまま（高度 `100`、速度 `1`、針路 `1`）。

---

## 完了条件（Success Criteria）

1. **上記の生存変異は、殺すか、同等だと証拠付きで示す。** 最終 head で `cd Frontend && npm run test:mutation:changed -- --base origin/main` を走らせ、本スライスが触ったコンポーネント行について、表の「殺す」は Survived / NoCoverage に残らない。「同等」は PR 本文に本 spec の証拠を書く。コンポーネント配下は CI の変異ゲートが報告のみでも、この条件は満たす。
2. **T-P4 と T-M1 / T-M2 が、リテラルどおり通る。** `Object.keys(next).length === 0` を常に偽に戻す、メモの拒否時に保護を上げない、遅延 fetch 完了時に常に下書きを上書きする、のいずれかで、対応するテストが落ちる（R1）。
3. **既存の T8 / T8b / 部分編集 / 整数・格子・矢印キーのテストを弱めない**（R7）。
4. **振る舞いは変えない。** 例外:（a）プレースホルダ修正で空欄が `"0"` に見えないこと、（b）機体切替で Current state / Refresh を即座に消し、かつ切替前の間隔 fetch が後から返っても前機の Current を戻さないこと（見つかったバグ修正）。空欄拒否と `"0"` の意味は変えない。
5. **プレースホルダを含めた場合**は T-PH と `Frontend/README.md` の該当段落更新が同じ PR に入る。含めない場合は、未解決事項に残し、README を触れない。Current state クリアのバグ修正も README に実測どおり書く。
6. **品質ゲート。** PR 本文に必須見出し（反証テスト、確定経路、変異テスト（変更行）、既存テストの変更、触れないファイル）。typecheck / lint / format:check / tailwind:check / test / build の末尾を本文に貼る。
7. Frontend の typecheck / lint / format:check / tailwind:check / test / build が通る。CI が通る。
8. バグを直してユーザーから見える振る舞いが変わったときだけ、README（と、必要な場合はルート README）を同じ PR で更新する。未実装のことは書かない。
9. **T-M3 / T-M4 / T-M5 がリテラルどおり通る。** `:126` を外すと T-M3、切替時 Current state クリアを戻すと T-M4、間隔の `cancelled` ガードを外すと T-M5 が落ちる（R1）。

ブラウザでの手動確認は、プレースホルダ修正を含めたときは必須。Controller / Operator で空欄が 0 に見えないこと、空欄確定が拒否されること、機体切替直後に Refresh が前機の Current state を出さないことを確認し、本文に観測事実を書く。

---

## 影響範囲

- **変えるもの**: `Frontend/components/instructionMemo.test.tsx`、`Frontend/components/controlAircraftApply.test.tsx`、本 spec。プレースホルダを含めるときだけ、3 コンポーネントの `placeholder="0"` 削除と `Frontend/README.md`。見つかったバグ修正として `instructionMemo.tsx` の機体切替時 Current state クリア、間隔 fetch の `cancelled` ガード（初回取得と同じ）、README の該当記述。
- **変えないもの**: Backend、API、サンプル、`utility/display` のパーサとステッパ、#154 の表示、#155 の格子、#157 の巡航保持、メモの 3 秒間隔が下書きを触らないこと、レーダー選択時の埋め込み、巡航／復行／出発。
- **確定経路（R4）**: 本スライスは新しい確定規則を足さない。T-P4 / T-M1 / T-M2 / T-M3 は既存の RECORD / EXECUTE / CONFIRM 拒否のあとの同期を見る。空欄拒否は既存テストと、T-PH を含めるときだけ再確認する。

## 実装計画

1. T-P4 をパイロット両コンポーネントに追加する（既存ハーネスを再利用）。
2. メモに deferred fetch のハーネスを足し、T-M1 と T-M2 を追加する。
3. プレースホルダを含めるなら、3 コンポーネントから `placeholder="0"` を外し、T-PH と README を更新する。
4. 機体切替で Current state を消すバグ修正、T-M3（`:126` 殺し）と T-M4（切替クリア）を追加し、README を実測に合わせる。
5. 間隔 fetch に初回と同じ `cancelled` ガードを入れ、T-M5（切替後に前機の間隔 fetch が返っても Current / Refresh を戻さない）を追加する。
6. Jest / lint / format / build と `test:mutation:changed` を走らせ、生存表を PR 本文に書く。

## 検証

上記テスト、lint / format / jest / build、`test:mutation:changed`、CI。同等変異は本文でトリアージする。

## 未解決事項

なし（採用案は上のとおり）。再検討候補:

- 最後のエラーを消したあとも、確定または機体切替まで未送信ドラフトを残すか（案 B）。本スライスでは今の追従を固定する。
- メモの 3 秒間隔で、保護が下りていれば下書きも実測更新するか（案 C）。やらない。
- プレースホルダ修正をこの PR に含めるか → **含めた**（3 コンポーネントから `placeholder="0"` を削除、T-PH、Frontend README）。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-instruction-input-integers/spec.md](../20261129-instruction-input-integers/spec.md)
- [spec/20261129-rejected-altitude-preserved/spec.md](../20261129-rejected-altitude-preserved/spec.md)
- [spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- [AGENTS.md](../../AGENTS.md)（R1–R10）
- [`.cursor/rules/pr-quality-gates.mdc`](../../.cursor/rules/pr-quality-gates.mdc)
