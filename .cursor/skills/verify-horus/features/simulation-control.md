---
code:
  - Frontend/components/simulationControlButtons.tsx
  - Frontend/utility/api/simulation.ts
  - Frontend/app/api/simulation/[action]/route.ts
  - Frontend/utility/api/backendRewrites.mjs
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/SimulationController.java
tests:
  - Frontend/components/simulationControlButtons.test.tsx
spec:
  - spec/20260509-phase5-simulation-speed/spec.md
drive: .cursor/skills/verify-horus/drive/simulation-control.mjs
---

# シミュレーションの開始・停止・倍速

Operator 画面の SIMULATION CONTROL で、時間を止める・進める・倍速にする。

## Sub-features

- `pause-freezes-positions` PAUSE の間、位置 API の座標が変わらない。
- `start-resumes-motion` START SIMULATION で座標が動き出す。
- `time-scale-sets-speed` 4× と 1× で `/api/simulation/speed` の `speedMultiplier` が 4 と 1 になる。

## How to get to it (user POV)

- `/operator` の右パネル下部「SIMULATION CONTROL」。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive simulation-control`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/simulation-control/` に残る。
- 証拠: `paused.png`、`time-scale.png`。

## Gotchas

- シミュレーションの実行状態を返す API は無い。止まっているかは座標の差で見る。
- RESET ボタンは無い（Backend に reset API が無い）。
