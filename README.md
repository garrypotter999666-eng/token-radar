# Token Radar — pre-token protocols ranked by implied value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/garrypotter999666-eng/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/garrypotter999666-eng/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Entry for make.fun's **Build the best token launch radar** bounty ($1,325 in USDC).
It reads one sealed DefiLlama snapshot, finds every protocol that records no token and
is not a wrapped, staked or bridged product of one that trades, ranks them by an implied
launch value, and hands in a dashboard a reader can use.

## What it does

`main.ts` (Node 22, standard library only) reads `/input/snapshot.json` and writes:

- `board.json` — 198 ranked rows: all 40 protocols on the snapshot's watchlist, plus
  158 more pre-token protocols below the $50M floor. Every row carries an implied value
  and a six-step farm plan with cost and time.
- `data.js` — the same board in the compact form the dashboard renders.
- `dashboard/` — a static page (no network, no framework): sortable and filterable
  board, a detail view for every protocol with its farm plan and the model's working,
  a live-token view, and a model page with every comparable multiple.
- `screenshots/` — the board, a protocol detail view and a filtered view.
- `dossier.json` — built with `vendor/makefun-board.ts`, the summary the judge reads.

## The model (radar-2)

No protocol name is ever special-cased. One function scores every row, from the
snapshot's own figures alone:

```
implied = TVL × comparable multiple × growth multiplier × maturity multiplier

comparable multiple = median market-cap / TVL of the live-token protocols in the
    same category (ratios outside 0.005–5 dropped), shrunk toward the global
    median with a prior weight of 4, clamped to [0.05, 0.75]
growth multiplier   = 1 + clamp(7-day TVL change, -50%, +100%) / 100 × 0.5
maturity multiplier = 0.6 + min(age in days, 1095) / 1095 × 0.4
    (age unknown: 365 days)
```

The comparable multiple is the point: a lending protocol is priced like live lending
protocols trade, a DEX like live DEXes trade — not at one flat multiple for the whole
universe. The dashboard's sandbox re-runs the same function when the reader moves the
growth-weight slider, and re-ranks the board live.

A protocol records no token — the snapshot never proves it has none — so every implied
value is this radar's own claim, and every farm plan is framed as positioning before a
launch that may never come, with the capital at risk stated up front.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Then open `out/dashboard/index.html` in a browser. The page reads `out/data.js` and
needs no network.

## Licence

MIT — see `LICENSE`.
