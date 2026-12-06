# Swagger テスト用サンプルデータ

バックエンド起動後、`http://localhost:8080/docs.html` の Swagger UI で各 API を「Try it out」でテストする際に使用できるサンプルです。

**詳細なマニュアルテスト手順**: [MANUAL_TEST.md](./MANUAL_TEST.md) を参照してください。

## 使い方

1. バックエンドを起動: `./gradlew bootRun`（Backend ディレクトリで）
2. ブラウザで `http://localhost:8080/docs.html` を開く
3. **シミュレーション開始**: `POST /simulation/start` を実行
4. 対象 API の「Try it out」をクリック
5. 以下の JSON を Request body にコピー＆ペースト（該当する場合）
6. 「Execute」をクリック

## 推奨テスト順序

### パターン A: 1 機ずつ spawn する場合

1. `POST /simulation/start` — シミュレーション開始
2. `POST /api/aircraft/spawn-with-flightplan` — `spawn-with-flightplan-sample.json` または `spawn-with-flightplan-minimal.json` を使用
3. `GET /api/aircraft/{callsign}/flightplan` — フライトプラン状態確認
4. `POST /api/aircraft/{callsign}/direct-to` — `direct-to-sample.json` を使用（Direct To テスト）
5. `POST /api/aircraft/{callsign}/resume-navigation` — フライトプラン再開

### パターン B: シナリオ一括ロードから始める場合

1. `POST /api/scenario/load` — Request body に **`scenario-load-minimal.json`**（1 機）をコピペ。空域がクリアされ、機体がスポーンする。**シミュレーションは自動開始されない**（`GET /simulation/status` で `isSimulationRunning: false` を確認可）
2. `POST /simulation/start` — シミュレーション開始
3. 以降は `GET /api/aircraft/{callsign}/flightplan` など（上記パターン A の 3 以降）

## サンプルファイル一覧

| ファイル | 用途 |
|----------|------|
| quickstart-arrival-sample.json | 既定 START WITH SAMPLE 相当。OSHIMA1A / AKSEL1K / AROSA2C / AKSEL2C / GODIN2A + ATIS `34L`。開始状態は公示高度制約を機種上限内で満たし UNABLE 空（`Frontend/data/` と同内容） |
| quickstart-departure-sample.json | VAMOS FOUR 出発サンプル。`VAMOS4.RWY34L_34R` + TATEYAMA、`depart` で RJTT 34L 始端から DEPART、VA 後 SID（`Frontend/data/` とバイト同期） |
| quickstart-arrival-open-vector.json | 旧い空ルート到着 5 機（非既定。アップロード比較用） |
| scenario-load-minimal.json | `POST /api/scenario/load` 用。1 機・空の route（Swagger / 手動の最小例）。コールサイン `SCLOAD01` |
| wake-heavy-medium-intrail.json | ターミナル内 H→M 後続（~4.2 NM・同高度）。`POST /api/scenario/load` 直後に `GET /api/conflict/all`・`/violations`・`/aircraft/MEDW01` が `WAKE` / 5.0 NM / H-M / `currentSeparationViolation=true`。既定到着サンプルでは t = 0 の WAKE は出ない。訓練用近似 |
| spawn-with-flightplan-sample.json | T09 セクター（伊豆・駿河湾付近）。KOITO→BOKJO→AOIKU。spawn は KOITO 東約 5km |
| spawn-with-flightplan-minimal.json | T09 最短テスト（KOITO→UNAGI）。spawn は KOITO 東約 5km、約 1 分で KOITO 通過 |
| assign-flightplan-sample.json | `POST /api/aircraft/{callsign}/flightplan` 用。Body の callsign は path と一致させる（サーバが path を優先） |
| direct-to-sample.json | Direct To 指示（fixName: UNAGI, resumeFlightPlan: true） |

## 自動テストとの対応

- `SimulationSpeedIntegrationTest`（Backend）は `scenario-load-minimal.json` と同一内容を `src/test/resources/fixtures/scenario-load-minimal.json` に置き、`PUT /simulation/speed` とシミュ進行後の位置変化を検証します。
- `closest-centerline-golden.json`（本ディレクトリが正本）は Frontend `testdata/` と Backend `src/test/resources/fixtures/` に同一内容を置き、PR-D の最寄り中心線選択ゴールデン表として両側テストが参照する。
- `WakeHeavyMediumIntrailScenarioIntegrationTest` は `wake-heavy-medium-intrail.json` を `POST /api/scenario/load` し、コンフリクト 3 エンドポイントの WAKE H-M 一致を検証する。境界・検出器一致は `WakeDetectorApiAgreementTest`。

## 注意

- route 内の fix は waypoints.json に存在する名称を使用すること
- T09 デフォルトセクター付近: KOITO, UNAGI, BOKJO, AOIKU 等
