---
code:
  - Frontend/components/conflictSummaryStrip.tsx
  - Frontend/components/selectedAircraftConflictsPanel.tsx
  - Frontend/components/separationViolationAlerts.tsx
  - Frontend/utility/api/conflict.ts
  - Frontend/app/api/conflict/statistics/route.ts
  - Frontend/app/api/conflict/aircraft/[callsign]/route.ts
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/ConflictAlertController.java
tests:
  - Frontend/components/selectedAircraftConflictsPanel.test.tsx
  - Frontend/components/separationViolationAlerts.test.tsx
spec:
  - spec/20261129-stca-current-violation/spec.md
  - spec/20261129-separation-minimum-indication/spec.md
  - spec/20260509-phase4-conflict-bff-ui/spec.md
drive: .cursor/skills/verify-horus/drive/conflict-alerts.mjs
---

# STCA コンフリクト表示

画面上部の STCA 件数と、選択した機のコンフリクト一覧が、Backend の判定と一致して表示される。

## Sub-features

- `strip-matches-api` 上部の「STCA R/W/Sep/pairs」が `/api/conflict/statistics` と一致し、pairs が 1 以上。
- `select-aircraft-in-pair` コンフリクトのペアに入っている機を、レーダーのクリックで選べる。
- `selected-aircraft-pairs-match-api` 選択機の「STCA pairs (selected) · N」が `/api/conflict/aircraft/<callsign>` の件数と一致する。

## How to get to it (user POV)

- `/controller` と `/operator` の上部ストリップ。`/operator` で機を選ぶと右パネルに一覧が出る。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive conflict-alerts`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/conflict-alerts/` に残る。
- 証拠: `strip.png`、`selected-pairs.png`。
- シナリオは「START HANEDA 28-AIRCRAFT SAMPLE」（開始時から STCA が出る）。

## Gotchas

- Haneda サンプルには同一座標の 2 機がある。重なった機は先頭の 1 機しか選べないので、drive はペアのどれかが選べれば良い。
- ストリップと API は別々に更新される。drive は PAUSE して一致を待つ。
