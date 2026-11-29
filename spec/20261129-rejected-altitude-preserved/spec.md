# 拒否した巡航高度を保持する（速度・経路の保存後も）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)、[spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- **リポジトリ配置**: `spec/20261129-rejected-altitude-preserved/spec.md`
- **前提 main**: `9d15120`（#155 100 ft 入力、#156 品質ゲート マージ後）
- **API**: 変えない。`Backend/src/main`、`Frontend/app/api`、`Frontend/data`、`aip` の差分は空。

## 概要

フライトプラン設定で、巡航高度に刻み外（3050）や負値（-100）を入れて拒否されたあと、速度や経路を保存すると、拒否中の入力が格納値に黙って戻り、エラーメッセージも消える。保存値への漏れ（#155 の X6b）は止まっているが、ユーザーは拒否されたことに気づけない。本スライスは、**拒否中の高度テキストとエラーを、ユーザーが高度を直す・消す・機体（グループ）を切り替えるまで残す**。速度・経路は独立に保存してよいが、拒否中の高度を書き換えたり、エラーを消したりしてはならない。巡航の -100 も他入力と同じ拒否メッセージを出す。空欄 blur は中止として格納表示へ戻す。グループ Apply の部分適用（高度だけ書かない）は明示し、適用後に高度欄を消さない。API は変えない。1 PR。

## 背景・課題

### 現状（main `9d15120`、コードで確認）

出典は #155 の r2/r3 レビュー（`/workspace/horus-verify-votes/pr155-r2-findings.txt`、`pr155-r3-findings.txt`）。ブラウザでは速度 blur や経路並べ替え、OdGroup Apply のあと 3050 とメッセージが消える。Jest は親の再レンダーを再現していないため、同じ穴を見逃している。

**機ごとの巡航（`Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx`）**

| 確認した振る舞い | 位置 |
|---|---|
| `aircraft` が変わるたびに、巡航高度を格納値の整フィート表示へ戻し、エラーを消す。親（`app/flight-plan-setup/page.tsx` の `handleRouteChangeForCallsign` :283–304）は速度・経路の保存でも新しい `aircraft` オブジェクトを渡すので、拒否中の 3050 がここで消える | :82–90 |
| 解決値が `<= 0` なら `null`（-100 / 0 / 空欄） | `resolveCruiseAltitude` :108 |
| 100 ft 刻みでなければ `null`（3050） | 同 :109 |
| 経路の `commit()` は解決失敗時に格納高度へフォールバックする。漏れは防げるが、UI は保持しない | :123–126。呼び出し: フィックス追加 :206、ATS :213、Suggest :229、`RouteFixList` :291 |
| 高度 blur で非有限または `<= 0` のとき、**メッセージなし**で格納値に戻し、エラーを消す。-100 がここに入る | `commitCruiseField("altitude")` :145–149 |
| 刻み外はメッセージを出して return（入力は当面残る） | 同 :151–153 |
| 速度 blur は `resolveCruiseAltitude(...) ??` 格納値を使い、**エラーを消し、高度テキストを格納値へ書き戻す** | `commitCruiseField("speed")` :167–176 |
| 高度の `onChange` はエラーを消す（#155。巡航側にテストなし） | :351–353 |

**O/D グループ（`Frontend/components/flight-plan-setup/OdGroupSection.tsx`）**

| 確認した振る舞い | 位置 |
|---|---|
| `routeByOd` または `key` が変わるたびに、欄をマップの値へ戻し、エラーを消す。`page.tsx` の `handleRouteChange` :254–280 と `routeByOd` の `useMemo` :447–449 が、部分適用のあと新しい Map を渡す | `useEffect` :64–74 |
| 刻み外（`isAtcAltitudeMultipleOf100` が false。-100 を含む）は拒否し、書く高度は格納値 | `resolveGroupCruiseAltitude` :83–84 |
| 拒否かつ経路・速度が両方とも未変更なら `onRouteChange` しない（3050 だけ Apply は変更なし） | `applyResolvedCruise` :102–104 |
| 拒否でも経路または速度が変わっていれば、格納高度 + 新しい経路・速度で `onRouteChange` する（部分適用）。その後 :64–74 が 3050 とメッセージを消す | 同 :105–109。`applyToGroup` :115–120。ATS :123–127、Suggest :137–139 も同じ関数 |
| 高度の `onChange` はエラーを消す（テストなし） | :233–234 |

**既存テストの穴**

- `AircraftRouteEditor.test.tsx` の「rejected 3050 が速度・経路保存に漏れない」（:175–246）は `onApplyRoute` の引数だけを見る。保存後の欄の値とメッセージを見ておらず、親の再レンダー（:82–90）も再現しない。
- `OdGroupSection.test.tsx` の同種テスト（:103–140）はメッセージ残存を期待しているが、`renderGroup`（:27–50）は `onRouteChange` のあと `routeByOd` を更新しない。本番では :64–74 が走るので、Jest は緑、ブラウザではメッセージが消える。

`isAtcAltitudeMultipleOf100(-100)` はすでに false（`utility/display/atcAltitudeStep.ts` :19–24）。メモ・パイロット・グループ Apply 単体は -100 でメッセージを出す。機ごとの巡航だけが :145–149 の `<= 0` 枝で先にリセットする。

### 課題

拒否は保存を止めても、直後の別欄の操作で入力と説明が消える。-100 は巡航で何も出ない。グループの部分適用は実装済みだが仕様になく、適用後に拒否中の高度が消える。#156 の R8（エラーは編集・対象切替・成功で消す）と、無関係な欄の保存で消えることとは別である。

### なぜ今か

#155 の残件（r2/r3 非ブロッキング）で、品質ゲート（#156）の「確定経路をテストする」「エラーの寿命をテストする」がまさにこの穴を対象にしている。表示の保持だけなので 1 PR に収まる。

---

## 方針

### 決定方針

1. **拒否中の巡航高度（テキストとエラー）は残す。** ユーザーが高度欄を直すか空にするか、有効な高度の確定に成功するか、機体または O/D グループを切り替えるまで。速度 blur、経路の並べ替え・追加・ATS・Suggest、グループ Apply は、これを消しても書き換えてもいけない。
2. **他欄は独立に保存する。** 拒否中でも速度・経路の変更は保存してよい。書く巡航高度は**格納値**のまま（漏れ禁止は維持）。保存後も欄には拒否中の値とメッセージが残る。
3. **負値も同じメッセージ。** 機ごとの巡航で -100（および新たに入れた 0 / 非有限）を blur したときは、格納値へ黙って戻さず、`ATC_ALTITUDE_STEP_ERROR_MESSAGE`（`Altitude must be a multiple of 100 ft`）を出し、入力を残す。**空欄 blur は中止**として格納表示へ戻し、エラーは出さない。グループはすでに -100 で同メッセージを出す。これを維持し、部分適用後も消さない。
4. **グループ Apply を明示する。** 高度だけが拒否で経路・速度が未変更 → 何も書かない（現状どおり）。高度が拒否で経路または速度が変更 → 経路・速度だけ書き、高度は格納値、**欄とエラーは残す**。高度が有効 → 全部書き、エラーを消す。Suggest / ATS の即時適用も同じ。
5. **エラーの寿命（R8）は高度欄に閉じる。** 高度の編集、対象切替、有効な高度の確定成功では消してよい（現状の `onChange` クリアを維持し、テストを足す）。無関係な欄の保存では消さない。
6. **#154 / #155 の保持規則は維持。** 未編集の端数・刻み外の格納値は、表示だけ触っても書き換えない。開始高度と JSON 取り込みは対象外。
7. **API・サンプル・バックエンドは変えない。**
8. **テストは親の再レンダーを通す。** `onApplyRoute` / `onRouteChange` が props に戻るステートフルなハーネス（または同等）を使い、:82–90 と :64–74 が走ったあとでも欄とメッセージが残ることを固定する。`Frontend/test-utils/commit.ts`（`blurUntouched` / `expectNothingCommitted`）を、未編集 blur や「何も書かない」経路で使う。

### 検討した他案

| 案 | 判断 |
|---|---|
| A. 拒否中の高度を残し、他欄は独立保存（採用） | レビュー指摘と PdM の既定に一致。漏れも起きない |
| B. 高度が拒否のあいだは速度・経路も保存しない | 他欄の作業を止める。採用しない（再検討可） |
| C. 現状のまま「漏れさえなければリセットしてよい」 | ユーザーが拒否に気づけない。却下 |
| D. -100 を巡航でも黙って戻す（現状） | 他入力と不一致。却下 |
| E. バックエンド検証を足す | API 変更。不要。却下 |

### トレードオフ

拒否中の高度が残るので、速度を直したあとも 3050 と理由が見える。部分適用を続けるため、Export 上の巡航高度は格納値のままで、欄の 3050 とは違う。これは「まだ確定していない」状態として README に書く。空欄 blur は中止として格納表示へ戻す。0 や -100 はメッセージ付きで残す。

---

## 完了条件

1. **機ごとの巡航。** 3050 を blur して拒否されたあと、速度を 460 に保存しても、高度欄は 3050 のまま、`Altitude must be a multiple of 100 ft` が残る。`onApplyRoute` は `cruiseAltitude: <格納値>` と新しい速度だけで、3050 は書かない。経路の並べ替え・フィックス追加でも同様（親が新しい `aircraft` を返したあとも）。
2. **機ごとの巡航の負値。** -100 を blur すると、同じメッセージが出て -100 が残る。格納値へリセットしない。`onApplyRoute` は呼ばない。その後の速度保存でも欄とメッセージは残る。
3. **グループ Apply。** 3050 だけで Apply しても `onRouteChange` しない（欄とメッセージは残る）。3050 のまま速度だけ変えて Apply すると、経路・速度は保存され、高度は格納値、**欄は 3050、メッセージは残る**（`routeByOd` 更新後も）。-100 も同じ。有効な 32000 の Apply は高度も含めて保存し、エラーを消す。
4. **エラーの寿命。** 機ごと・グループとも、高度欄の編集、対象切替（別機 / 別 O/D、または選択解除）、有効な高度の確定成功でメッセージが消える。無関係な欄の保存では消えない。
5. **#154 の未編集保持は維持。** 端数の格納巡航（31000.4）を触らず blur / Apply しても書き換えず、エラーも出さない。
6. **範囲外は変えない。** 開始高度 53 / 54 / 30999 は保存できる。Instruction memo / パイロット / GO AROUND / DEPART の 100 ft 拒否は維持。API・サンプル JSON は無変更。
7. **Frontend README** の巡航高度の段落を、拒否中の保持、他欄の独立保存、-100、グループの部分適用に合わせて更新する。実装したことだけを書く。
8. **品質ゲート。** PR 本文にテンプレートの必須見出しを埋める（反証テスト、確定経路、変異テスト（変更行）、既存テストの変更、触れないファイル）。`cd Frontend && npm run test:mutation:changed -- --base origin/main` を最終 head で実行し、要約を本文に貼る。`utility/**` の Survived / NoCoverage は 0。コンポーネントの未検出は本文で triage。typecheck / lint / format:check / tailwind:check / test / build の末尾を本文に貼る。Backend は触らない。
9. Frontend の typecheck / lint / format:check / tailwind:check / test / build が通る。CI（既存ジョブ + mutation / PR body）が通る。

### 反証テスト（R1。戻すと落ちること）

テストはステートフルなハーネス（`onApplyRoute` / `onRouteChange` の結果を props に戻す）を通す。引数だけ見て欄を見ないテストでは条件 1–3 を満たさない。

| ID | 振る舞い | 戻し方 | 落ちるテスト（新設または拡張） |
|---|---|---|---|
| T1 | 拒否した 3050 が速度保存のあと欄に残り、メッセージも残る。保存される高度は格納値 | 速度確定で高度テキストを格納値へ戻す、またはエラーを消す（:167–176 相当）。または `aircraft` / `routeByOd` 効果で同様に消す | 機ごと: 3050 → 速度 460 blur → `toHaveValue(3050)` かつ alert 残、`cruiseAltitude` は格納値 |
| T2 | 同じことが経路並べ替え（およびフィックス追加か ATS の少なくとも 1 つ）のあとも成り立つ | `commit()` 後の `aircraft` 効果（:82–90）でリセットする | 機ごと: 3050 → Move later → 欄 3050、alert 残、経路だけ変わる |
| T3 | 巡航 -100 は同じメッセージで残り、保存しない | :145–149 の黙ったリセットを戻す | 機ごと: -100 blur → alert、値 -100、`expectNothingCommitted(onApplyRoute)` |
| T4 | グループ: 3050 + 速度変更の Apply は部分適用し、欄とメッセージは `routeByOd` 更新後も残る | :64–74 で Apply のたびに高度を戻す、または拒否時に Apply 全体をやめる | グループ: 3050 → 速度 460 Apply → `cruiseAltitude` 格納値・`cruiseSpeed` 460、欄 3050、alert 残 |
| T5 | グループ: 3050 だけの Apply は何も書かない | 拒否時に無条件 `onRouteChange` する | `expectNothingCommitted`、欄 3050、alert 残 |
| T6 | 高度の編集・対象切替・成功でメッセージが消える（R8） | `onChange` / 切替 / 成功時のクリアを外す | 機ごととグループそれぞれ。編集・切替・32000 成功の 3 経路 |
| T7 | 未編集の 31000.4 は保存もエラーもしない（#154） | 表示丸めを格納してしまう | 既存 M3 を維持。必要なら `blurUntouched` を使う |

フィクスチャは格納値と拒否値を必ず違う数にする（R2。例: 格納 31000、拒否 3050）。

### 範囲外をピンするテスト（R6）

既存テストで足りるものは流用し、弱めない（R7）。

| 不変 | ピン |
|---|---|
| 開始高度 53 / 54 / 30999 は 100 ft 拒否しない | 既存 `InitialPositionEditor` の M4 系 |
| 未編集の端数巡航は保持 | 既存 M3（T7） |
| memo / パイロットの刻み外・負値拒否 | 既存コンポーネントテスト |
| Backend、BFF、サンプル、aip は無変更 | `git diff --stat origin/main -- Backend/src/main Frontend/app/api Frontend/data aip` が空。PR 本文の「触れないファイル」に貼る |

Instruction memo、ControlAircraft、InputAircraftInfo、GO AROUND / DEPART、開始高度、JSON 取り込み、公示制約表示は本 PR で触らない。

---

## 影響範囲

- **変えるもの**: `AircraftRouteEditor.tsx` とテスト、`OdGroupSection.tsx` とテスト、必要なら小さなテストハーネス、`Frontend/README.md`、本 spec。
- **変えないもの**: Backend、API、サンプル JSON、`atcAltitudeStep` の判定そのもの（メッセージ文字列も変えない）、他の高度入力、#154 の表示規則。
- **README**: `Frontend/README.md` のフライトプラン設定・巡航高度の段落。ルート README に同じ記述があれば揃える。

## 実装計画

1. 拒否中フラグ（または「高度ドラフトが格納表示と異なる」）を、同じ機体 / 同じ O/D への props 更新では消さない。切替と、有効な高度の確定成功では同期し直す。
2. `commitCruiseField("speed")` と `commit()` は格納高度で他欄を保存し、高度テキストとエラーを触らない。高度 blur の空欄は格納へ戻す（中止）。`<= 0` / 刻み外は同じ拒否メッセージで入力を残す。
3. グループの `applyResolvedCruise` の部分適用は残し、`routeByOd` 効果は拒否中の高度ドラフトを上書きしない。
4. ステートフル・ハーネスで T1–T7 と R8 を固定する。README を更新する。

## 検証

上記テスト、lint / format / jest / build、`test:mutation:changed`、CI。ブラウザ（フライトプラン設定）: 3050 拒否 → 速度変更で Export は格納高度と新速度、欄は 3050 とメッセージのまま。-100 でもメッセージ。グループ Apply も同様。機体切替で消えること。

## 未解決事項（実装ではこのまま固定。再検討する場合は PR 前に決める）

なし（採用案は上のとおり）。再検討候補だけ記録する。

- 高度が拒否のあいだ、速度・経路の保存も止めるか（案 B）。本スライスは独立保存。
- 空欄 blur は中止として格納表示へ戻す（採用）。0 / -100 はメッセージ付き拒否。
- 巡航の 0 に対する文言を “positive multiple” に分けるか。本スライスは既存メッセージを共用する。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-altitude-input-100ft/spec.md](../20261129-altitude-input-100ft/spec.md)
- [spec/20261129-review-quality-gates/spec.md](../20261129-review-quality-gates/spec.md)
- [AGENTS.md](../../AGENTS.md)（R1–R10）
- [`.cursor/rules/pr-quality-gates.mdc`](../../.cursor/rules/pr-quality-gates.mdc)
- [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md)
