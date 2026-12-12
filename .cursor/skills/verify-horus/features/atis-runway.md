---
code:
  - Frontend/components/atisPanel.tsx
  - Frontend/app/controller/page.tsx
  - Frontend/utility/api/atis.ts
  - Frontend/app/api/atis/route.ts
  - Frontend/app/api/atis/[airportIcao]/route.ts
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/AtisController.java
tests:
  - Frontend/components/atisPanel.test.tsx
  - Frontend/components/atisPanel.repro.test.tsx
  - Frontend/utility/api/atis.parseStrictInt.test.ts
spec:
  - spec/20261122-atis-runway-in-use/spec.md
  - spec/20261123-atis-revision/spec.md
  - spec/20261122-uniform-wind/spec.md
  - spec/20261122-atis-qnh/spec.md
drive: .cursor/skills/verify-horus/drive/atis-runway.mjs
---

# ATIS（使用滑走路・風）

Controller 画面で使用滑走路と風を変えると ATIS の識別符号と本文が更新され、Operator 画面にも反映される。Operator では読み取り専用。

## Sub-features

- `controller-sets-runway` Runway in use を 16R にすると API の使用滑走路が 16R、revision が増える。
- `controller-sets-wind` 風向 160・風速 12 を Apply wind すると、ATIS 本文が「WIND 160 DEGREES 12 KNOTS」になる。
- `operator-sees-atis` Operator 画面の ATIS が RWY 16R と風 160 を表示する。
- `operator-atis-read-only` Operator 画面に Runway in use の選択と Apply wind が無い。

## How to get to it (user POV)

- `/controller` 上部の ATIS パネル。`/operator` は同じパネルを読み取り専用で表示する。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive atis-runway`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/atis-runway/` に残る。
- 証拠: `controller.png`、`operator.png`。

## Gotchas

- 滑走路変更の保存が終わる前に風を入力すると、保存完了で入力欄が元に戻り、Apply wind が空入力になる。UI に新しい滑走路が出るのを待ってから入力する（drive は `INFO x · RWY 16R` を待つ）。
- ATIS は Backend のメモリ上。シナリオ読込で初期化される。
