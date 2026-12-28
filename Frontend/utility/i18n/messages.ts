export const jaMessages = {
  "home.tagline":
    "訓練用 ATC レーダーシミュレータ。Controller が音声で指示し、Operator が復唱して機体を動かします。",
  "home.loading": "LOADING...",
  "home.loadJson": "LOAD SCENARIO JSON FILE",
  "home.failedStart": "Failed to start simulation",
  "home.helpLink": "使い方 / HOW TO USE",
  "home.controller.title": "CONTROLLER (管制官役)",
  "home.controller.body":
    "レーダーを見ながら音声で指示を出す。発出した指示をメモとして記録する。航空機の直接操作は行わない。",
  "home.controller.cta": "Go to Controller →",
  "home.operator.title": "OPERATOR (パイロット役)",
  "home.operator.body":
    "復唱しながら指示を入力し送信する。高度・速度・針路、Direct To、Resume などで機体を動かす。",
  "home.operator.cta": "Go to Operator →",
  "home.flightPlanSetup.title": "FLIGHT PLAN SETUP",
  "home.flightPlanSetup.body":
    "羽田サンプルの作成、O/D ごとの経路定義、複数機への一括割当ができる。",
  "home.flightPlanSetup.cta": "Go to Flight Plan Setup →",
  "sample.arrival-star.label": "START WITH SAMPLE (サンプルで始める)",
  "sample.arrival-star.summary": "{count} 機 · RJTT RNAV STAR · ATIS 34L",
  "sample.departure-vamos.label":
    "START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)",
  "sample.departure-vamos.summary": "{count} 機 · RJTT VAMOS FOUR · ATIS 34L",
  "sample.arrival-open-vector.label":
    "START OPEN-VECTOR ARRIVALS (経路なし到着・誘導練習)",
  "sample.arrival-open-vector.summary":
    "{count} 機 · open vector (no STAR) · ATIS default 16R",
  "sample.tokyo-approach.label":
    "START TOKYO APPROACH SAMPLE (東京アプローチ 3 機)",
  "sample.tokyo-approach.summary":
    "{count} 機 · Tokyo Approach · ATIS default 16R",
  "sample.haneda-28.label":
    "START HANEDA 28-AIRCRAFT SAMPLE (羽田 28 機・混雑)",
  "sample.haneda-28.summary": "{count} 機 · Haneda congestion · STCA on start",
  "sample.tokyo-weather.label":
    "START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象)",
  "sample.tokyo-weather.summary": "{count} 機 · weather cells + wind profile",
  "lang.ja": "日本語",
  "lang.en": "EN",
  "lang.groupLabel": "Language",
  "help.back": "← トップへ戻る",
  "help.title": "使い方",
  "help.toc": "目次",
  "help.what.id": "what",
  "help.what.title": "Horus とは",
  "help.what.p1":
    "Horus は訓練用の ATC レーダーシミュレータです。公式の管制間隔や MVA の代替ではありません。",
  "help.what.p2":
    "想定は二人運用です。Controller（管制官役）と Operator（パイロット役）が役割を分けて同じシミュレーションを扱います。",
  "help.what.p3":
    "Controller と Operator の画面は実際の管制卓に合わせて意図的に英語表示のままとし、トップ・使い方・Flight Plan Setup は日本語 / 英語を切り替えられます。",
  "help.start.id": "getting-started",
  "help.start.title": "はじめ方",
  "help.start.p1": "トップページから次のいずれかでシナリオを始めます。",
  "help.start.li1":
    "到着サンプル「START WITH SAMPLE」— RJTT RNAV STAR 到着（ATIS 34L）。",
  "help.start.li2":
    "出発サンプル「START VAMOS DEPARTURE SAMPLE」— RJTT VAMOS FOUR 出発（ATIS 34L）。",
  "help.start.li3":
    "「LOAD SCENARIO JSON FILE」で独自のシナリオ JSON を読み込む（例: 段階スポーン tokyo-staggered-arrival.json）。",
  "help.start.li4":
    "Flight Plan Setup（/flight-plan-setup）で経路を組み立てて投入する。",
  "help.start.imgAlt": "トップページのサンプル開始ボタンと JSON 読込",
  "help.roles.id": "roles",
  "help.roles.title": "役割",
  "help.roles.p1":
    "Controller: レーダーを見ながら音声で指示を出す。発出指示をメモとして記録する。航空機の直接操作（API 送信）は行わない。",
  "help.roles.p2":
    "Operator: 管制官の音声指示を復唱しながら入力し、バックエンドへ送信して機体を動かす。",
  "help.roles.p3":
    "推奨は二人で Controller と Operator を分担する運用です。一人で試すときはブラウザを二つ開き、一方を /controller、他方を /operator にすると同じセッションを扱えます。",
  "help.roles.imgAlt": "Controller の指示メモ（INSTRUCTION MEMO）入力欄",
  "help.operator.id": "operator-controls",
  "help.operator.title": "Operator 操作の概要",
  "help.operator.p1":
    "Operator 画面では選択機に対して次の操作ができます（実際の管制卓に合わせ、画面は意図的に英語表示です）。",
  "help.operator.li1": "高度・速度・針路の操縦目標送信",
  "help.operator.li2": "Direct To / Hold（Fix 選択または入力）",
  "help.operator.li3": "最終進入（JOIN FINAL） / 進入復行（GO AROUND）",
  "help.operator.li4":
    "出発初期上昇（DEPART） / タワー移管（HAND OFF TO TOWER）",
  "help.operator.li5": "Resume",
  "help.operator.li6": "SID/STAR 割当（RJTT / RJAA）",
  "help.operator.li7": "通過高度制限（CROSSING ALTITUDE）の SET / CLEAR",
  "help.operator.li8": "squawk 設定と緊急コード",
  "help.operator.li9": "緊急事態フラグ（MAYDAY / PAN PAN）",
  "help.operator.li10": "セクターハンドオフ表示フラグ",
  "help.operator.li11": "シミュレーション制御（START / PAUSE・時間倍率）",
  "help.operator.li12": "段階スポーン保留の表示（SCHEDULED SPAWNS）",
  "help.operator.li13": "定期自動スポーン（AUTO SPAWN）",
  "help.operator.li14": "セッション記録と REPORT（SESSION RECORDING）",
  "help.operator.imgAltControls":
    "Operator の高度・速度・針路入力と EXECUTE COMMAND",
  "help.operator.imgAlt": "Operator の AUTO SPAWN パネル",
  "help.radar.id": "reading-radar",
  "help.radar.title": "レーダーの読み方",
  "help.radar.p1":
    "データブロックにコールサイン・高度・速度などが表示されます。経路表示のオン/オフ、表示範囲、中心、セクター選択はサイドの設定から変更できます。",
  "help.radar.p2": "主な警報・印（訓練用近似）:",
  "help.radar.li1": "STCA — 航空機間コンフリクト（Sep ストリップ・違反バナー）",
  "help.radar.li2": "MSAW — 最低安全高度警報（MSA / LOW。公式 MVA ではない）",
  "help.radar.li3":
    "気象セル進入 — データブロックの WX / WX?（気象セル塗りトグルとは独立）",
  "help.radar.li4": "UNABLE ALT — SID/STAR 公示高度制約に届かないときの短い印",
  "help.radar.imgAlt": "Controller レーダー上の交通とデータブロック",
  "help.weather.id": "weather",
  "help.weather.title": "気象",
  "help.weather.p1":
    "シナリオ JSON の気象セルをレーダーに描画します。強度は HEAVY / MODERATE / LIGHT（ほか EXTREME）です。",
  "help.weather.p2":
    "RADAR DISPLAY の「WEATHER CELLS」トグル直下の高度帯セレクトで、セル塗り／輪郭の表示だけを帯で絞れます（警報タグや風読出しは連動しません）。",
  "help.weather.p3":
    "任意の windProfile があるときは高度ごとの風を読取専用で表示します。",
  "help.weather.p4":
    "デモはトップの「START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象)」から開始できます（「LOAD SCENARIO JSON FILE」で public/samples/tokyo-weather-scenario.json を読むこともできます）。",
  "help.weather.p5":
    "Operator の WEATHER CELLS パネルで ADD CELL / EDIT / REMOVE / CLEAR ALL ができ、任意の DRIFT SPEED (KT) と DRIFT HDG (DEG) を付けられます。ドリフト中のセルはレーダー上で移流し、5 分予報の矢印・破線円・HHH/SS タグを重ねます。",
  "help.weather.p6":
    "機体データブロックの WX（INSIDE）/ WX?（PREDICTED）と、左上の WX バナー（INSIDE は赤・PREDICTED は琥珀）は Horus の訓練用補助で、標準 STARS 表示ではありません。SESSION RECORDING の REPORT には WEATHER ALERTS / WEATHER AIRCRAFT があります。",
  "help.weather.p7":
    "Flight Plan Setup の WEATHER セクションでは気象セルと windProfile をシナリオに編集でき、保存済みセルは経路プレビュー地図にレーダー同色で描画されます（ドリフト中は 5 分予報矢印と HHH/SS）。セル行の PLACE ON MAP で選択し、プレビュー地図のクリックまたは円内ドラッグで中心緯度・経度を置けます（手入力と同じ）。Operator の WIND PROFILE パネルではレベルを ADD / EDIT / REMOVE したあと APPLY で、セッション中のプロファイル全体を差し替えます（読取専用の風表示はそのポールで追従します）。",
  "help.weather.imgAlt": "レーダー上の気象セル塗りレイヤー",
  "help.fps.id": "flight-plan-setup",
  "help.fps.title": "Flight Plan Setup",
  "help.fps.p1":
    "/flight-plan-setup で機体の経路を編集します。Suggest / ATS による経路提案、spawnTime の編集、WEATHER / AUTO SPAWN のシナリオ設定、JSON の Import / Export、シナリオ投入（シミュレーション開始）ができます。画面は日本語 / 英語に対応し、ページ上部の言語切替（日本語 / EN）で切り替えられます。",
  "help.fps.imgAlt": "Flight Plan Setup の経路編集画面",
  "help.session.id": "session-recording",
  "help.session.title": "セッション記録と REPORT",
  "help.session.p1":
    "Operator の SESSION RECORDING がシナリオ load 以降の航跡・イベント要約を表示します。",
  "help.session.p2":
    "DOWNLOAD TRACKS (CSV) / DOWNLOAD EVENTS (JSONL) で保存できます。折りたたみ REPORT では集計 KPI と整数採点（SCORING / DEDUCTIONS）を表示し、DOWNLOAD REPORT (JSON) で保存できます。",
  "help.session.p3":
    "同じ SESSION RECORDING パネルの折りたたみ WEATHER ALERTS は、気象アラートの変化を時系列で一覧します。展開したときと REFRESH WEATHER ALERTS を押したときに読み込みます。折りたたみ INSTRUCTIONS & ALERTS は管制指示と STCA/MSAW の変化を時系列で一覧します。",
  "help.session.imgAlt": "SESSION RECORDING パネルと展開した WEATHER ALERTS",
  "help.open.id": "open-source",
  "help.open.title": "オープンソースと改変について",
  "help.open.p1":
    "Horus は MIT License で公開されています（リポジトリの LICENSE を参照）。",
  "help.open.p2":
    "研究や実験のために、コードを自由に書き換えて使ってください。たとえば、音声認識ツールと組み合わせていま指示を出している航空機をハイライトする、表示や操作系を認知・ヒューマンファクタ実験向けに変える、といった使い方を歓迎します。",
  "help.open.repo": "GitHub リポジトリ（HorusATC/Horus）",
  "help.open.p4":
    "手続き・空港データなど AIP Japan 由来の内容は最新でない場合があり、政府作成ではなく、運用には使えません（各 README の AIP 注記を参照）。",
  "fps.header.title": "フライトを計画",
  "fps.header.emptyHint":
    "コールサインを決めて空港を 2 つ選ぶだけ。あとはチャートが引き受けます。",
  "fps.header.count": "この計画には {count} 機あります。",
  "fps.action.hanedaSample": "Haneda サンプル",
  "fps.action.suggestingRoutes": "経路を提案中…",
  "fps.action.sampleWithRoutes": "経路付きサンプル",
  "fps.action.import": "読み込み",
  "fps.action.export": "書き出し",
  "fps.action.addAnother": "機体を追加",
  "fps.action.starting": "開始中…",
  "fps.action.startSimulation": "シミュレーション開始",
  "fps.nav.home": "ホーム",
  "fps.section.aircraft": "機体",
  "fps.spawn.summary": "即時 {immediate} 機 · 予約 {scheduled} 機",
  "fps.status.atsDataLoadFailed":
    "ATS 経路データを読み込めませんでした。ATS 経路の提案とプレビューが制限される場合があります。\n{detail}",
  "fps.status.loadedHanedaTemplate":
    "Haneda テンプレートを読み込みました（{count} 機）",
  "fps.status.loadingTemplateSuggest":
    "テンプレートを読み込み、経路を提案しています…",
  "fps.status.suggestingProgress":
    "経路を提案中… {completed}/{total}（{origin}→{destination}）",
  "fps.status.loadedAllSuggested":
    "{count} 機を提案経路付きで読み込みました（{success}/{total} O/D）",
  "fps.status.loadedPartialSuggested":
    "{count} 機を読み込み、O/D {total} 組のうち {success} 組に経路を提案しました",
  "fps.status.noSuggestionFor": "提案なし: {pairs}",
  "fps.status.imported": "{count} 機を読み込みました",
  "fps.status.errorDetail": "エラー: {detail}",
  "fps.status.exported": "JSON に書き出しました",
  "fps.status.noAircraftToLoad": "エラー: 読み込む機体がありません",
  "fps.status.cannotStart":
    "エラー: シミュレーションを開始できません。\n{issues}",
  "fps.status.loadingScenario": "シナリオを読み込んでいます…",
  "fps.status.loadedRedirecting": "シナリオを読み込みました。画面を移動します…",
  "fps.status.fixAlreadyOnRoute": "{fix} はすでにこの経路にあります",
  "fps.status.appendedFromPreview": "プレビューから {fix} を末尾に追加しました",
  "fps.status.insertedFromPreview":
    "プレビューから {fix} を巡航経路の {position} 番目に挿入しました",
  "fps.status.deleted": "{callsign} を削除しました",
  "fps.status.placedLookingUp":
    "{callsign} を {origin} に配置しました。経路を検索しています…",
  "fps.status.placedWithFixes":
    "{callsign} を {origin} に配置し、フィックス {count} 個の経路を設定しました。チャートの Now をドラッグすると開始位置を動かせます。",
  "fps.status.placedSuggestFailed":
    "{callsign} を {origin} に配置しました。経路を提案できませんでした: {detail}",
  "fps.status.noRouteFoundDetail": "経路が見つかりません",
  "fps.confirm.deleteAircraft": "{callsign} を削除しますか？",
  "fps.add.error.required": "エラー: コールサイン・出発地・目的地は必須です",
  "fps.add.error.odDiffer":
    "エラー: 出発地と目的地には別の空港を選んでください",
  "fps.add.error.callsignExists":
    "エラー: コールサイン {callsign} はすでに存在します",
  "fps.add.title": "新しいフライト",
  "fps.add.helper": "出発空港から開始します。配置するとすぐに経路が入ります。",
  "fps.add.callsign": "コールサイン",
  "fps.add.origin": "出発地",
  "fps.add.destination": "目的地",
  "fps.add.place": "チャートに配置",
  "fps.add.cancel": "キャンセル",
  "fps.airport.loading": "空港を読み込み中…",
  "fps.airport.placeholder": "ICAO・IATA・空港名",
  "fps.airport.noMatch": "一致する空港がありません",
  "fps.table.routeNotSet": "経路未設定",
  "fps.table.delete": "削除",
  "fps.route.enterFixName": "フィックス名を入力してください",
  "fps.route.addedFix": "{callsign} に {fix} を追加しました",
  "fps.route.appliedAts":
    "{callsign} に ATS 経路を適用しました（ウェイポイント {count} 個）",
  "fps.route.suggested":
    "{callsign} に提案経路を設定しました（ウェイポイント {count} 個）",
  "fps.route.noRouteForOd": "この O/D の経路が見つかりません",
  "fps.route.selectAircraft":
    "機体を選択してください。チャートとこの経路欄は選択した機体に連動します。",
  "fps.route.title": "経路",
  "fps.route.helper":
    "行をドラッグするか、「上へ」「下へ」で並べ替えます。フィックスを外すとすぐにチャートへ反映されます。",
  "fps.route.suggesting": "提案中…",
  "fps.route.suggestAgain": "もう一度提案",
  "fps.route.orPickAirway": "または航空路を選ぶ",
  "fps.route.addFix": "フィックスを追加",
  "fps.route.fixPlaceholder": "KOI と入力して Enter",
  "fps.route.fixListLoading": "フィックス一覧を読み込み中です。",
  "fps.route.noMatchingFix": "一致するフィックス名がありません。",
  "fps.route.cruiseAlt": "巡航高度 (ft)",
  "fps.route.cruiseSpd": "巡航速度 (kt)",
  "fps.ats.filter": "経路を絞り込む",
  "fps.ats.filterPlaceholder": "経路名または説明…",
  "fps.ats.noMatch":
    "一致する ATS 経路がありません。ウェイポイントを手入力してください（例: T09 なら KOITO, BOKJO, AOIKU）。",
  "fps.ats.selectRoute": "経路を選択（{count} 件表示）:",
  "fps.fixList.empty": "空港間のフィックスはまだありません。",
  "fps.fixList.up": "上へ",
  "fps.fixList.down": "下へ",
  "fps.fixList.remove": "外す",
  "fps.fixList.moveEarlier": "{fix} を前へ移動",
  "fps.fixList.moveLater": "{fix} を後ろへ移動",
  "fps.fixList.removeAria": "{fix} を外す",
  "fps.spawn.title": "スポーン時刻",
  "fps.spawn.helper":
    "シミュレーション開始から {callsign} が出現するまでの秒数。0 = 即時。",
  "fps.spawn.label": "スポーン時刻（開始からの秒数）",
  "fps.start.title": "開始状態",
  "fps.start.helper":
    "チャートの Now をドラッグすると {callsign} を動かせます。下の数値も連動します。",
  "fps.od.title": "同じ空港間をひとつの経路に",
  "fps.od.expandAll": "すべて開く",
  "fps.od.collapseAll": "すべて閉じる",
  "fps.od.helper":
    "出発地と目的地が同じ全機を上書きします。機体ごとの経路は上の欄で編集します。",
  "fps.od.aircraftCount": "{count} 機",
  "fps.od.routesDiverge":
    "このグループには経路の異なる機体があります。以下の欄はテンプレート順で最初の機体の値です。機体ごとの編集には上の「経路」欄を使ってください。",
  "fps.od.suggest": "経路を提案",
  "fps.od.suggestingEllipsis": "...",
  "fps.od.orChooseAts": "または ATS 経路から選択:",
  "fps.od.groupCruiseAlt": "グループ巡航高度 (ft)",
  "fps.od.groupCruiseSpd": "グループ巡航速度 (kt)",
  "fps.od.applyAll": "全 {count} 機に同じ経路を適用",
  "fps.od.applyHelper":
    "この O/D の全機を上書きします。経路の提案と ATS 経路の選択はグループ全体へ即座に適用されるため、このボタンは手入力で編集したあとにだけ使います。",
  "fps.od.appliedAts":
    "グループの全 {count} 機に ATS 経路を適用しました（ウェイポイント {waypoints} 個）",
  "fps.od.suggestedAll":
    "グループの全 {count} 機に提案経路を設定しました（ウェイポイント {waypoints} 個）",
  "fps.chart.title": "チャート",
  "fps.chart.atsLower": "ATS 下層",
  "fps.chart.helper":
    "フィックスをクリックすると末尾に追加、緑の区間をクリックすると最寄りのフィックスを挿入します。オレンジの Now マーカーをドラッグすると開始位置が動きます。",
  "fps.chart.empty1": "機体を選択すると経路を表示します",
  "fps.chart.empty2": "（一覧の行、または展開した O/D グループのコールサイン）",
  "fps.chart.waypointsNotFound": "{callsign}: ウェイポイントが見つかりません",
  "fps.chart.missing": "未検出: {fixes}",
  "fps.chart.legendOrigin": "出発地",
  "fps.chart.legendDestination": "目的地",
  "fps.chart.legendStart": "開始位置（矢印は針路）",
  "fps.chart.noNearbyFix":
    "その地点から {km} km 以内にウェイポイント・NAVAID・空港がありません",
  "fps.validate.duplicateCallsigns":
    "コールサインが重複しています: {callsigns}",
  "fps.validate.emptyRoute": "経路が空です: {callsigns}",
  "fps.validate.invalidSpawnTime":
    "spawnTime が不正です: {callsigns}（0..{max} の整数）",
  "fps.weather.title": "気象",
  "fps.weather.helper":
    "シナリオに載せる気象セルと高度別風です。空のままなら weather キーは書き出しません。",
  "fps.weather.cells.title": "気象セル",
  "fps.weather.cells.add": "追加",
  "fps.weather.cells.edit": "編集",
  "fps.weather.cells.remove": "削除",
  "fps.weather.cells.placeOnMap": "PLACE ON MAP",
  "fps.weather.cells.placeHint":
    "地図をクリックして CELL {n} を配置 · Esc で解除",
  "fps.weather.cells.save": "確定",
  "fps.weather.cells.cancel": "キャンセル",
  "fps.weather.cells.empty": "セルはまだありません。",
  "fps.weather.cells.latitude": "緯度",
  "fps.weather.cells.longitude": "経度",
  "fps.weather.cells.radiusNm": "半径 (NM)",
  "fps.weather.cells.intensity": "強度",
  "fps.weather.cells.baseAltitudeFt": "下端高度 (ft)",
  "fps.weather.cells.topAltitudeFt": "上端高度 (ft)",
  "fps.weather.cells.driftSpeedKt": "ドリフト速度 (kt・任意)",
  "fps.weather.cells.driftHeadingDeg": "ドリフト方位 (度・任意)",
  "fps.weather.wind.title": "風プロファイル",
  "fps.weather.wind.add": "追加",
  "fps.weather.wind.edit": "編集",
  "fps.weather.wind.remove": "削除",
  "fps.weather.wind.save": "確定",
  "fps.weather.wind.cancel": "キャンセル",
  "fps.weather.wind.empty": "風レベルはまだありません。",
  "fps.weather.wind.altitudeFt": "高度 (ft)",
  "fps.weather.wind.directionDeg": "風向 (度)",
  "fps.weather.wind.speedKt": "風速 (kt)",
  "fps.weather.error.latitude": "緯度は -90 から 90 の数値です",
  "fps.weather.error.longitude": "経度は -180 から 180 の数値です",
  "fps.weather.error.radiusNm": "半径は 0.5 から 200 NM の数値です",
  "fps.weather.error.intensity":
    "強度は LIGHT / MODERATE / HEAVY / EXTREME のいずれかです",
  "fps.weather.error.baseAltitudeFt": "下端高度は 0 から 60000 の整数です",
  "fps.weather.error.topAltitudeFt": "上端高度は 0 から 60000 の整数です",
  "fps.weather.error.baseAboveTop": "下端高度は上端高度以下にしてください",
  "fps.weather.error.driftSpeedKt": "ドリフト速度は 0 から 150 kt の数値です",
  "fps.weather.error.driftHeadingDeg": "ドリフト方位は 0 から 360 度の数値です",
  "fps.weather.error.driftHeadingRequired":
    "ドリフト速度が 0 より大きいときは方位が必要です",
  "fps.weather.error.driftSpeedRequired":
    "ドリフト方位を入れるときは速度も必要です",
  "fps.weather.error.altitudeFt": "高度は 0 から 60000 の整数です",
  "fps.weather.error.directionDeg": "風向は 1 から 360 の整数です",
  "fps.weather.error.speedKt": "風速は 0 から 99 の整数です",
  "fps.weather.error.altitudeNotAscending":
    "風プロファイルの高度は重複なく昇順である必要があります",
  "fps.autoSpawn.title": "AUTO SPAWN",
  "fps.autoSpawn.helper":
    "シナリオ開始時に定期自動スポーンを ON にします。オフのままなら autoSpawn キーは書き出しません。",
  "fps.autoSpawn.enabled": "シナリオに AUTO SPAWN を含める",
  "fps.autoSpawn.difficulty": "DIFFICULTY",
  "fps.autoSpawn.interval": "INTERVAL (SIM S)",
  "fps.autoSpawn.maxAircraft": "MAX AIRCRAFT",
  "fps.autoSpawn.templateSet": "TEMPLATE SET",
  "fps.autoSpawn.chooseTemplateSet": "テンプレートセットを選ぶ",
  "fps.autoSpawn.customTemplates": "CUSTOM TEMPLATES ({count})",
  "fps.autoSpawn.weights": "TEMPLATE WEIGHTS",
  "fps.autoSpawn.weightFor": "WEIGHT {callsign}",
  "fps.autoSpawn.seed": "SEED（任意）",
  "fps.autoSpawn.seedPlaceholder": "空欄で省略",
  "fps.autoSpawn.seedClear": "SEED をクリア",
  "fps.autoSpawn.error.seed": "SEED は int32 範囲の整数です（空欄で省略）",
} as const;

export type MessageKey = keyof typeof jaMessages;

export const enMessages: { readonly [K in MessageKey]: string } = {
  "home.tagline":
    "ATC radar simulation for training. Controller speaks instructions; Operator reads back and sends them to move aircraft.",
  "home.loading": "LOADING...",
  "home.loadJson": "LOAD SCENARIO JSON FILE",
  "home.failedStart": "Failed to start simulation",
  "home.helpLink": "HOW TO USE / 使い方",
  "home.controller.title": "CONTROLLER (管制官役)",
  "home.controller.body":
    "View radar and give verbal instructions. Record your issued instructions as memos. No direct aircraft control.",
  "home.controller.cta": "Go to Controller →",
  "home.operator.title": "OPERATOR (パイロット役)",
  "home.operator.body":
    "Listen, read back, and input instructions. Send altitude, speed, heading, Direct To, and Resume to control aircraft.",
  "home.operator.cta": "Go to Operator →",
  "home.flightPlanSetup.title": "FLIGHT PLAN SETUP",
  "home.flightPlanSetup.body":
    "Create Haneda samples, define routes by O/D pair, assign flight plans to multiple aircraft in bulk.",
  "home.flightPlanSetup.cta": "Go to Flight Plan Setup →",
  "sample.arrival-star.label": "START WITH SAMPLE (サンプルで始める)",
  "sample.arrival-star.summary": "{count} aircraft · RJTT RNAV STAR · ATIS 34L",
  "sample.departure-vamos.label":
    "START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)",
  "sample.departure-vamos.summary":
    "{count} aircraft · RJTT VAMOS FOUR · ATIS 34L",
  "sample.arrival-open-vector.label":
    "START OPEN-VECTOR ARRIVALS (経路なし到着・誘導練習)",
  "sample.arrival-open-vector.summary":
    "{count} aircraft · open vector (no STAR) · ATIS default 16R",
  "sample.tokyo-approach.label":
    "START TOKYO APPROACH SAMPLE (東京アプローチ 3 機)",
  "sample.tokyo-approach.summary":
    "{count} aircraft · Tokyo Approach · ATIS default 16R",
  "sample.haneda-28.label":
    "START HANEDA 28-AIRCRAFT SAMPLE (羽田 28 機・混雑)",
  "sample.haneda-28.summary":
    "{count} aircraft · Haneda congestion · STCA on start",
  "sample.tokyo-weather.label":
    "START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象)",
  "sample.tokyo-weather.summary":
    "{count} aircraft · weather cells + wind profile",
  "lang.ja": "日本語",
  "lang.en": "EN",
  "lang.groupLabel": "Language",
  "help.back": "← Back to home",
  "help.title": "How to use",
  "help.toc": "Contents",
  "help.what.id": "what",
  "help.what.title": "What Horus is",
  "help.what.p1":
    "Horus is a training ATC radar simulator. It is not a substitute for official separation minima or MVA.",
  "help.what.p2":
    "It is designed for a two-person setup: Controller (ATC role) and Operator (pilot role) share the same simulation.",
  "help.what.p3":
    "The Controller and Operator screens intentionally stay in English like real ATC consoles, while the top page, this guide, and Flight Plan Setup switch between Japanese and English.",
  "help.start.id": "getting-started",
  "help.start.title": "Getting started",
  "help.start.p1": "From the top page, start a scenario in one of these ways:",
  "help.start.li1":
    "Arrival sample “START WITH SAMPLE” — RJTT RNAV STAR arrivals (ATIS 34L).",
  "help.start.li2":
    "Departure sample “START VAMOS DEPARTURE SAMPLE” — RJTT VAMOS FOUR departure (ATIS 34L).",
  "help.start.li3":
    "Load a custom scenario JSON via “LOAD SCENARIO JSON FILE” (e.g. staggered spawn tokyo-staggered-arrival.json).",
  "help.start.li4":
    "Build and load a scenario in Flight Plan Setup (/flight-plan-setup).",
  "help.start.imgAlt": "Home page sample start buttons and JSON load",
  "help.roles.id": "roles",
  "help.roles.title": "Roles",
  "help.roles.p1":
    "Controller: watches the radar and gives verbal instructions; records issued clearances as memos; does not send aircraft-control APIs.",
  "help.roles.p2":
    "Operator: reads back, enters instructions, and sends them to the backend to move aircraft.",
  "help.roles.p3":
    "The recommended flow is two people. For solo use, open two browser windows — one on /controller and one on /operator — against the same session.",
  "help.roles.imgAlt": "Controller instruction memo (INSTRUCTION MEMO) inputs",
  "help.operator.id": "operator-controls",
  "help.operator.title": "Operator controls overview",
  "help.operator.p1":
    "On the Operator screen you can apply the following to the selected aircraft (the screen is intentionally in English, like a real ATC console):",
  "help.operator.li1": "Altitude, speed, and heading targets",
  "help.operator.li2": "Direct To / Hold (fix pick or typed fix)",
  "help.operator.li3": "Final approach (JOIN FINAL) / go-around (GO AROUND)",
  "help.operator.li4":
    "Initial climb (DEPART) / tower handoff (HAND OFF TO TOWER)",
  "help.operator.li5": "Resume",
  "help.operator.li6": "SID/STAR assignment (RJTT / RJAA)",
  "help.operator.li7":
    "Crossing altitude restrictions (CROSSING ALTITUDE) SET / CLEAR",
  "help.operator.li8": "Squawk entry and emergency codes",
  "help.operator.li9": "Emergency flag (MAYDAY / PAN PAN)",
  "help.operator.li10": "Sector handoff display flag",
  "help.operator.li11": "Simulation controls (START / PAUSE and speed presets)",
  "help.operator.li12": "Scheduled spawn queue (SCHEDULED SPAWNS)",
  "help.operator.li13": "Auto spawn (AUTO SPAWN)",
  "help.operator.li14": "Session recording and REPORT (SESSION RECORDING)",
  "help.operator.imgAltControls":
    "Operator altitude, speed, and heading inputs with EXECUTE COMMAND",
  "help.operator.imgAlt": "Operator AUTO SPAWN panel",
  "help.radar.id": "reading-radar",
  "help.radar.title": "Reading the radar",
  "help.radar.p1":
    "Data blocks show callsign, altitude, speed, and related fields. Route display, range, center, and sector selection are available in the side settings.",
  "help.radar.p2": "Main alerts and marks (training approximations):",
  "help.radar.li1":
    "STCA — aircraft conflict (Sep strip and violation banners)",
  "help.radar.li2":
    "MSAW — minimum safe altitude alert (MSA / LOW; not official MVA)",
  "help.radar.li3":
    "Weather cell alerts — data-block WX / WX? (independent of the weather-cell paint toggle)",
  "help.radar.li4":
    "UNABLE ALT — short mark when a SID/STAR published altitude constraint is unreachable",
  "help.radar.imgAlt": "Controller radar with traffic and a data block",
  "help.weather.id": "weather",
  "help.weather.title": "Weather",
  "help.weather.p1":
    "Scenario JSON weather cells are painted on the radar. Intensities include HEAVY / MODERATE / LIGHT (and EXTREME).",
  "help.weather.p2":
    "An altitude-band select under the radar “weather cells” toggle filters cell fill/outline only (alert tags and wind readout are not linked).",
  "help.weather.p3":
    "When a windProfile is present, wind by altitude is shown read-only.",
  "help.weather.p4":
    "Start the demo from the top-page “START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象)” button (or load public/samples/tokyo-weather-scenario.json via “LOAD SCENARIO JSON FILE”).",
  "help.weather.p5":
    "On Operator, the WEATHER CELLS panel supports ADD CELL / EDIT / REMOVE / CLEAR ALL with optional DRIFT SPEED (KT) and DRIFT HDG (DEG). Drifting cells move on the radar and show a 5-minute drift arrow, dashed forecast circle, and HHH/SS tag.",
  "help.weather.p6":
    "Per-aircraft data-block tags WX (INSIDE) / WX? (PREDICTED) and the top-left WX alert banner (INSIDE red / PREDICTED amber) are a Horus training aid, not a standard STARS display. The session REPORT includes WEATHER ALERTS / WEATHER AIRCRAFT.",
  "help.weather.p7":
    "In Flight Plan Setup, the WEATHER section edits weather cells and windProfile into the scenario, and saved cells are drawn on the route preview map in radar colours (drifting cells show the 5-minute forecast arrow and HHH/SS). Use PLACE ON MAP on a cell row, then click the preview map or drag inside that cell’s circle to set its centre latitude/longitude (same as typing them). On Operator, the WIND PROFILE panel lets you ADD / EDIT / REMOVE levels and APPLY to replace the whole live profile (the read-only wind readout follows on its poll).",
  "help.weather.imgAlt": "Weather cell paint layer on the radar",
  "help.fps.id": "flight-plan-setup",
  "help.fps.title": "Flight Plan Setup",
  "help.fps.p1":
    "At /flight-plan-setup you edit aircraft routes: Suggest / ATS route search, spawnTime editing, WEATHER / AUTO SPAWN scenario settings, JSON import/export, and scenario load (Start simulation). The page is localized in Japanese and English; use the language switcher (日本語 / EN) at the top of the page.",
  "help.fps.imgAlt": "Flight Plan Setup route editing screen",
  "help.session.id": "session-recording",
  "help.session.title": "Session recording and REPORT",
  "help.session.p1":
    "Operator SESSION RECORDING shows track/event summary after scenario load.",
  "help.session.p2":
    "Save with DOWNLOAD TRACKS (CSV) / DOWNLOAD EVENTS (JSONL). The folded REPORT shows KPI totals and integer scoring (SCORING / DEDUCTIONS); DOWNLOAD REPORT (JSON) saves the report body.",
  "help.session.p3":
    "The collapsible WEATHER ALERTS timeline in the same SESSION RECORDING panel lists weather alert changes in order. It loads when expanded and when you press REFRESH WEATHER ALERTS. The collapsible INSTRUCTIONS & ALERTS timeline lists controller instructions and STCA/MSAW changes in order.",
  "help.session.imgAlt": "SESSION RECORDING panel with WEATHER ALERTS expanded",
  "help.open.id": "open-source",
  "help.open.title": "Open source and modification",
  "help.open.p1":
    "Horus is released under the MIT License (see LICENSE in the repository).",
  "help.open.p2":
    "You are welcome to rewrite the code freely for your research or experiments — for example, combining it with a speech recognition tool to highlight the aircraft currently being addressed, or changing displays and controls for cognitive / human-factors studies.",
  "help.open.repo": "GitHub repository (HorusATC/Horus)",
  "help.open.p4":
    "Procedure and aerodrome data derived from AIP Japan may not be current, is not government-made, and must not be used for operational ATC (see the AIP notes in the READMEs).",
  "fps.header.title": "Plan the flight",
  "fps.header.emptyHint":
    "Name the flight and pick two airports. The chart does the rest.",
  "fps.header.count": "{count} aircraft on this plan.",
  "fps.action.hanedaSample": "Haneda sample",
  "fps.action.suggestingRoutes": "Suggesting routes…",
  "fps.action.sampleWithRoutes": "Sample with routes",
  "fps.action.import": "Import",
  "fps.action.export": "Export",
  "fps.action.addAnother": "Add another aircraft",
  "fps.action.starting": "Starting…",
  "fps.action.startSimulation": "Start simulation",
  "fps.nav.home": "Home",
  "fps.section.aircraft": "Aircraft",
  "fps.spawn.summary": "{immediate} immediate · {scheduled} scheduled",
  "fps.status.atsDataLoadFailed":
    "Failed to load ATS route data. ATS route suggestions and preview may be limited.\n{detail}",
  "fps.status.loadedHanedaTemplate":
    "Loaded Haneda template ({count} aircraft)",
  "fps.status.loadingTemplateSuggest":
    "Loading template and suggesting routes...",
  "fps.status.suggestingProgress":
    "Suggesting routes… {completed}/{total} ({origin}→{destination})",
  "fps.status.loadedAllSuggested":
    "Loaded {count} aircraft with suggested routes ({success}/{total} O/D)",
  "fps.status.loadedPartialSuggested":
    "Loaded {count} aircraft, suggested routes for {success}/{total} O/D pairs",
  "fps.status.noSuggestionFor": "No suggestion for: {pairs}",
  "fps.status.imported": "Imported {count} aircraft",
  "fps.status.errorDetail": "Error: {detail}",
  "fps.status.exported": "Exported to JSON",
  "fps.status.noAircraftToLoad": "Error: No aircraft to load",
  "fps.status.cannotStart": "Error: Cannot start simulation.\n{issues}",
  "fps.status.loadingScenario": "Loading scenario...",
  "fps.status.loadedRedirecting": "Scenario loaded. Redirecting...",
  "fps.status.fixAlreadyOnRoute": "{fix} is already on this route",
  "fps.status.appendedFromPreview": "Appended {fix} from preview map",
  "fps.status.insertedFromPreview":
    "Inserted {fix} into cruise route at position {position}",
  "fps.status.deleted": "Deleted {callsign}",
  "fps.status.placedLookingUp":
    "Placed {callsign} at {origin}. Looking up a route…",
  "fps.status.placedWithFixes":
    "Placed {callsign} at {origin} with {count} fixes. Drag Now on the chart to move the start.",
  "fps.status.placedSuggestFailed":
    "Placed {callsign} at {origin}. Route suggestion failed: {detail}",
  "fps.status.noRouteFoundDetail": "no route found",
  "fps.confirm.deleteAircraft": "Delete aircraft {callsign}?",
  "fps.add.error.required":
    "Error: Callsign, origin, and destination are required",
  "fps.add.error.odDiffer": "Error: Origin and destination must differ",
  "fps.add.error.callsignExists": "Error: Callsign {callsign} already exists",
  "fps.add.title": "New flight",
  "fps.add.helper":
    "It starts at the origin airport. A route is filled in as soon as you place it.",
  "fps.add.callsign": "Callsign",
  "fps.add.origin": "Origin",
  "fps.add.destination": "Destination",
  "fps.add.place": "Place on the chart",
  "fps.add.cancel": "Cancel",
  "fps.airport.loading": "Loading airports…",
  "fps.airport.placeholder": "ICAO, IATA, or name",
  "fps.airport.noMatch": "No matching airport",
  "fps.table.routeNotSet": "Route not set",
  "fps.table.delete": "Delete",
  "fps.route.enterFixName": "Enter a fix name",
  "fps.route.addedFix": "Added {fix} to {callsign}",
  "fps.route.appliedAts": "Applied ATS route to {callsign} ({count} waypoints)",
  "fps.route.suggested": "Suggested route for {callsign} ({count} waypoints)",
  "fps.route.noRouteForOd": "No route found for this O/D",
  "fps.route.selectAircraft":
    "Select an aircraft. The chart and this route follow that flight.",
  "fps.route.title": "Route",
  "fps.route.helper":
    "Drag a row, or use Up and Down. Removing a fix updates the chart immediately.",
  "fps.route.suggesting": "Suggesting…",
  "fps.route.suggestAgain": "Suggest again",
  "fps.route.orPickAirway": "or pick an airway",
  "fps.route.addFix": "Add a fix",
  "fps.route.fixPlaceholder": "KOI, then Enter",
  "fps.route.fixListLoading": "Fix list is still loading.",
  "fps.route.noMatchingFix": "No matching fix names.",
  "fps.route.cruiseAlt": "Cruise altitude (ft)",
  "fps.route.cruiseSpd": "Cruise speed (kt)",
  "fps.ats.filter": "Filter routes",
  "fps.ats.filterPlaceholder": "Route name or description…",
  "fps.ats.noMatch":
    "No ATS routes match. Enter waypoints manually (e.g. KOITO, BOKJO, AOIKU for T09).",
  "fps.ats.selectRoute": "Select a route ({count} shown):",
  "fps.fixList.empty": "No fixes between the airports yet.",
  "fps.fixList.up": "Up",
  "fps.fixList.down": "Down",
  "fps.fixList.remove": "Remove",
  "fps.fixList.moveEarlier": "Move {fix} earlier",
  "fps.fixList.moveLater": "Move {fix} later",
  "fps.fixList.removeAria": "Remove {fix}",
  "fps.spawn.title": "Spawn time",
  "fps.spawn.helper":
    "Seconds from simulation start for {callsign}. 0 = immediate.",
  "fps.spawn.label": "Spawn time (s from start)",
  "fps.start.title": "Start state",
  "fps.start.helper":
    "Drag Now on the chart to move {callsign}. These numbers stay in sync.",
  "fps.od.title": "Same airports, one path",
  "fps.od.expandAll": "Expand all",
  "fps.od.collapseAll": "Collapse all",
  "fps.od.helper":
    "Overwrites every flight that shares this origin and destination. Each flight’s own route is edited above.",
  "fps.od.aircraftCount": "{count} aircraft",
  "fps.od.routesDiverge":
    'Aircraft in this group do not all share the same route. Fields below follow the first flight in the template order. Prefer the "Route" section above for per-aircraft edits.',
  "fps.od.suggest": "Suggest route",
  "fps.od.suggestingEllipsis": "...",
  "fps.od.orChooseAts": "or choose from ATS routes:",
  "fps.od.groupCruiseAlt": "Group cruise altitude (ft)",
  "fps.od.groupCruiseSpd": "Group cruise speed (kt)",
  "fps.od.applyAll": "Apply same route to all {count} aircraft",
  "fps.od.applyHelper":
    "Overwrites every flight with this O/D. Suggest route and ATS apply to the whole group immediately; use the button after manual text edits only.",
  "fps.od.appliedAts":
    "Applied ATS to all {count} in group ({waypoints} waypoints)",
  "fps.od.suggestedAll":
    "Suggested route for all {count} in group ({waypoints} waypoints)",
  "fps.chart.title": "Chart",
  "fps.chart.atsLower": "ATS lower",
  "fps.chart.helper":
    "Click a fix to add it at the end. Click a green leg to insert the nearest fix. Drag the orange Now marker to move where the flight starts.",
  "fps.chart.empty1": "Select an aircraft to preview route",
  "fps.chart.empty2": "(table row or callsign in an expanded O/D group)",
  "fps.chart.waypointsNotFound": "{callsign}: Waypoints not found",
  "fps.chart.missing": "Missing: {fixes}",
  "fps.chart.legendOrigin": "Origin",
  "fps.chart.legendDestination": "Destination",
  "fps.chart.legendStart": "Start, arrow is heading",
  "fps.chart.noNearbyFix":
    "No waypoint/NAVAID/airport within {km} km of that point",
  "fps.validate.duplicateCallsigns": "Duplicate callsigns: {callsigns}",
  "fps.validate.emptyRoute": "Empty route: {callsigns}",
  "fps.validate.invalidSpawnTime":
    "Invalid spawnTime: {callsigns} (integer 0..{max})",
  "fps.weather.title": "Weather",
  "fps.weather.helper":
    "Weather cells and altitude wind for this scenario. Leave empty to omit the weather key on export.",
  "fps.weather.cells.title": "Weather cells",
  "fps.weather.cells.add": "Add",
  "fps.weather.cells.edit": "Edit",
  "fps.weather.cells.remove": "Remove",
  "fps.weather.cells.placeOnMap": "PLACE ON MAP",
  "fps.weather.cells.placeHint": "Click map to place CELL {n} · Esc to cancel",
  "fps.weather.cells.save": "Save",
  "fps.weather.cells.cancel": "Cancel",
  "fps.weather.cells.empty": "No cells yet.",
  "fps.weather.cells.latitude": "Latitude",
  "fps.weather.cells.longitude": "Longitude",
  "fps.weather.cells.radiusNm": "Radius (NM)",
  "fps.weather.cells.intensity": "Intensity",
  "fps.weather.cells.baseAltitudeFt": "Base altitude (ft)",
  "fps.weather.cells.topAltitudeFt": "Top altitude (ft)",
  "fps.weather.cells.driftSpeedKt": "Drift speed (kt, optional)",
  "fps.weather.cells.driftHeadingDeg": "Drift heading (deg, optional)",
  "fps.weather.wind.title": "Wind profile",
  "fps.weather.wind.add": "Add",
  "fps.weather.wind.edit": "Edit",
  "fps.weather.wind.remove": "Remove",
  "fps.weather.wind.save": "Save",
  "fps.weather.wind.cancel": "Cancel",
  "fps.weather.wind.empty": "No wind levels yet.",
  "fps.weather.wind.altitudeFt": "Altitude (ft)",
  "fps.weather.wind.directionDeg": "Direction (deg)",
  "fps.weather.wind.speedKt": "Speed (kt)",
  "fps.weather.error.latitude": "Latitude must be a number from -90 to 90",
  "fps.weather.error.longitude": "Longitude must be a number from -180 to 180",
  "fps.weather.error.radiusNm": "Radius must be a number from 0.5 to 200 NM",
  "fps.weather.error.intensity":
    "Intensity must be LIGHT, MODERATE, HEAVY, or EXTREME",
  "fps.weather.error.baseAltitudeFt":
    "Base altitude must be a whole number from 0 to 60000",
  "fps.weather.error.topAltitudeFt":
    "Top altitude must be a whole number from 0 to 60000",
  "fps.weather.error.baseAboveTop":
    "Base altitude must be less than or equal to top altitude",
  "fps.weather.error.driftSpeedKt":
    "Drift speed must be a number from 0 to 150 kt",
  "fps.weather.error.driftHeadingDeg":
    "Drift heading must be a number from 0 to 360 degrees",
  "fps.weather.error.driftHeadingRequired":
    "Drift heading is required when drift speed is greater than 0",
  "fps.weather.error.driftSpeedRequired":
    "Drift speed is required when drift heading is set",
  "fps.weather.error.altitudeFt":
    "Altitude must be a whole number from 0 to 60000",
  "fps.weather.error.directionDeg":
    "Direction must be a whole number from 1 to 360",
  "fps.weather.error.speedKt": "Speed must be a whole number from 0 to 99",
  "fps.weather.error.altitudeNotAscending":
    "Wind profile altitudes must be unique and strictly ascending",
  "fps.autoSpawn.title": "AUTO SPAWN",
  "fps.autoSpawn.helper":
    "Turn on periodic auto spawn when this scenario loads. Leave off to omit the autoSpawn key on export.",
  "fps.autoSpawn.enabled": "Include AUTO SPAWN in the scenario",
  "fps.autoSpawn.difficulty": "DIFFICULTY",
  "fps.autoSpawn.interval": "INTERVAL (SIM S)",
  "fps.autoSpawn.maxAircraft": "MAX AIRCRAFT",
  "fps.autoSpawn.templateSet": "TEMPLATE SET",
  "fps.autoSpawn.chooseTemplateSet": "Choose a template set",
  "fps.autoSpawn.customTemplates": "CUSTOM TEMPLATES ({count})",
  "fps.autoSpawn.weights": "TEMPLATE WEIGHTS",
  "fps.autoSpawn.weightFor": "WEIGHT {callsign}",
  "fps.autoSpawn.seed": "SEED (optional)",
  "fps.autoSpawn.seedPlaceholder": "Leave blank to omit",
  "fps.autoSpawn.seedClear": "Clear SEED",
  "fps.autoSpawn.error.seed":
    "SEED must be an int32 integer (leave blank to omit)",
};

export const messagesByLocale = {
  ja: jaMessages,
  en: enMessages,
} as const;
