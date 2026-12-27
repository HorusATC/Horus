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
  "help.start.id": "getting-started",
  "help.start.title": "はじめ方",
  "help.start.p1": "トップページから次のいずれかでシナリオを始めます。",
  "help.start.li1":
    "到着サンプル「START WITH SAMPLE」— RJTT RNAV STAR 到着（ATIS 34L）。",
  "help.start.li2":
    "出発サンプル「START VAMOS DEPARTURE SAMPLE」— RJTT VAMOS FOUR 出発（ATIS 34L）。",
  "help.start.li3":
    "「LOAD SCENARIO JSON FILE」でシナリオ JSON を読み込む（例: tokyo-weather-scenario.json）。",
  "help.start.li4":
    "Flight Plan Setup（/flight-plan-setup）で経路を組み立てて投入する。",
  "help.roles.id": "roles",
  "help.roles.title": "役割",
  "help.roles.p1":
    "Controller: レーダーを見ながら音声で指示を出す。発出指示をメモとして記録する。航空機の直接操作（API 送信）は行わない。",
  "help.roles.p2":
    "Operator: 管制官の音声指示を復唱しながら入力し、バックエンドへ送信して機体を動かす。",
  "help.roles.p3":
    "推奨は二人で Controller と Operator を分担する運用です。一人で試すときはブラウザを二つ開き、一方を /controller、他方を /operator にすると同じセッションを扱えます。",
  "help.operator.id": "operator-controls",
  "help.operator.title": "Operator 操作の概要",
  "help.operator.p1":
    "Operator 画面では選択機に対して次の操作ができます（画面ラベルは英語のままの項目が多いです）。",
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
  "help.weather.id": "weather",
  "help.weather.title": "気象",
  "help.weather.p1":
    "シナリオ JSON の気象セルをレーダーに描画します。強度は HEAVY / MODERATE / LIGHT（ほか EXTREME）です。",
  "help.weather.p2":
    "レーダー表示の「気象セル」トグル直下の高度帯セレクトで、セル塗り／輪郭の表示だけを帯で絞れます（警報タグや風読出しは連動しません）。",
  "help.weather.p3":
    "任意の windProfile があるときは高度ごとの風を読取専用で表示します。",
  "help.weather.p4":
    "デモは public/samples/tokyo-weather-scenario.json を「LOAD SCENARIO JSON FILE」で読めます（トップのサンプルボタンにはありません）。",
  "help.fps.id": "flight-plan-setup",
  "help.fps.title": "Flight Plan Setup",
  "help.fps.p1":
    "/flight-plan-setup で機体の経路を編集します。Suggest / ATS による経路提案、spawnTime の編集、JSON の Import / Export、シナリオ投入（Start simulation）ができます。",
  "help.session.id": "session-recording",
  "help.session.title": "セッション記録と REPORT",
  "help.session.p1":
    "Operator の SESSION RECORDING がシナリオ load 以降の航跡・イベント要約を表示します。",
  "help.session.p2":
    "DOWNLOAD TRACKS (CSV) / DOWNLOAD EVENTS (JSONL) で保存できます。折りたたみ REPORT では集計 KPI と整数採点（SCORING / DEDUCTIONS）を表示し、DOWNLOAD REPORT (JSON) で保存できます。",
  "help.open.id": "open-source",
  "help.open.title": "オープンソースと改変について",
  "help.open.p1":
    "Horus は MIT License で公開されています（リポジトリの LICENSE を参照）。",
  "help.open.p2":
    "研究や実験のために、コードを自由に書き換えて使ってください。たとえば、音声認識ツールと組み合わせていま指示を出している航空機をハイライトする、表示や操作系を認知・ヒューマンファクタ実験向けに変える、といった使い方を歓迎します。",
  "help.open.repo": "GitHub リポジトリ（HorusATC/Horus）",
  "help.open.p4":
    "手続き・空港データなど AIP Japan 由来の内容は最新でない場合があり、政府作成ではなく、運用には使えません（各 README の AIP 注記を参照）。",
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
  "help.start.id": "getting-started",
  "help.start.title": "Getting started",
  "help.start.p1": "From the top page, start a scenario in one of these ways:",
  "help.start.li1":
    "Arrival sample “START WITH SAMPLE” — RJTT RNAV STAR arrivals (ATIS 34L).",
  "help.start.li2":
    "Departure sample “START VAMOS DEPARTURE SAMPLE” — RJTT VAMOS FOUR departure (ATIS 34L).",
  "help.start.li3":
    "Load a scenario JSON via “LOAD SCENARIO JSON FILE” (e.g. tokyo-weather-scenario.json).",
  "help.start.li4":
    "Build and load a scenario in Flight Plan Setup (/flight-plan-setup).",
  "help.roles.id": "roles",
  "help.roles.title": "Roles",
  "help.roles.p1":
    "Controller: watches the radar and gives verbal instructions; records issued clearances as memos; does not send aircraft-control APIs.",
  "help.roles.p2":
    "Operator: reads back, enters instructions, and sends them to the backend to move aircraft.",
  "help.roles.p3":
    "The recommended flow is two people. For solo use, open two browser windows — one on /controller and one on /operator — against the same session.",
  "help.operator.id": "operator-controls",
  "help.operator.title": "Operator controls overview",
  "help.operator.p1":
    "On the Operator screen you can apply the following to the selected aircraft (many UI labels stay in English):",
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
  "help.weather.id": "weather",
  "help.weather.title": "Weather",
  "help.weather.p1":
    "Scenario JSON weather cells are painted on the radar. Intensities include HEAVY / MODERATE / LIGHT (and EXTREME).",
  "help.weather.p2":
    "An altitude-band select under the radar “weather cells” toggle filters cell fill/outline only (alert tags and wind readout are not linked).",
  "help.weather.p3":
    "When a windProfile is present, wind by altitude is shown read-only.",
  "help.weather.p4":
    "Load the demo via “LOAD SCENARIO JSON FILE” from public/samples/tokyo-weather-scenario.json (not a top-page sample button).",
  "help.fps.id": "flight-plan-setup",
  "help.fps.title": "Flight Plan Setup",
  "help.fps.p1":
    "At /flight-plan-setup you edit aircraft routes: Suggest / ATS route search, spawnTime editing, JSON import/export, and scenario load (Start simulation).",
  "help.session.id": "session-recording",
  "help.session.title": "Session recording and REPORT",
  "help.session.p1":
    "Operator SESSION RECORDING shows track/event summary after scenario load.",
  "help.session.p2":
    "Save with DOWNLOAD TRACKS (CSV) / DOWNLOAD EVENTS (JSONL). The folded REPORT shows KPI totals and integer scoring (SCORING / DEDUCTIONS); DOWNLOAD REPORT (JSON) saves the report body.",
  "help.open.id": "open-source",
  "help.open.title": "Open source and modification",
  "help.open.p1":
    "Horus is released under the MIT License (see LICENSE in the repository).",
  "help.open.p2":
    "You are welcome to rewrite the code freely for your research or experiments — for example, combining it with a speech recognition tool to highlight the aircraft currently being addressed, or changing displays and controls for cognitive / human-factors studies.",
  "help.open.repo": "GitHub repository (HorusATC/Horus)",
  "help.open.p4":
    "Procedure and aerodrome data derived from AIP Japan may not be current, is not government-made, and must not be used for operational ATC (see the AIP notes in the READMEs).",
};

export const messagesByLocale = {
  ja: jaMessages,
  en: enMessages,
} as const;
