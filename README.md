# Token Radar — radar-7

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sagabolt/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sagabolt/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that ranks pre-token protocols by an implied launch
value, and shows a reader how to farm each one. An entry for make.fun's
[token-radar-01](https://make.fun/bounty/token-radar-01) bounty: build the best token launch radar ($1,325 in USDC,
10 places paid; deadline Mon 14 Dec 2026, 10:00 UTC).

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`input/snapshot.json`, 758
protocols as of 2026-11-14), scores every launch candidate, and writes:

- `board.json` — the ranked board (**198 rows**: all 40 watchlist protocols
  plus every other genuine candidate), each with an implied value and a
  7-step farm plan. Combined implied value **$3,862,794,859**.
- `data.js` — the same board as a script the dashboard reads, no network.
- `dashboard/` — a static, sortable, filterable board with a detail view per
  protocol, a KPI strip, a farm portfolio planner, a validation panel, a
  category breakdown, a live-token (comps) view, and an audit of every
  protocol the board does not rank.
- `screenshots/` — the board, a detail view and a filtered view (1440×900).
- `dossier.json` — the summary the judge reads, built with the vendored
  `makefun-board` library.

Top of the board on this snapshot: Steakhouse Financial ($548.6M implied,
$2.75B TVL), Sentora Curator ($509.2M), Gauntlet ($326.7M), Veda ($314.1M),
USDD ($192.2M).

## The model (radar-7)

```
implied = TVL × categoryMultiple × growth × maturity × breadth
```

- **categoryMultiple** is *fitted, not picked*: the median FDV/TVL of the
  live-token protocols in this same snapshot, per category, winsorized to
  [0.01, 3] and shrunk in log space toward the global median (weight 12;
  a category with fewer than 3 live comps falls back to the global median
  of 0.214×). Bridges price near 0.29–0.34×, lending near 0.16×, liquid
  staking near 0.10×.
- **growth** clamps the 7-day TVL change to −60…+120% at half weight.
- **maturity** rises from 0.6 to 1.0 over three years tracked with no token
  (unknown age counts as 365 days).
- **breadth** rewards multi-chain reach up to 1.18×.
- **Readiness** (0–100, display only, never the rank key) blends maturity,
  growth, scale and breadth.

A protocol is a launch candidate when it records no token (no market cap,
no CoinGecko id, no symbol) **and** is not a wrapped, staked or bridged
product of a token that already trades — the watchlist's own exclusion
rule, applied to every row. The audit accounts for all 758 protocols:
342 pre-token → 198 ranked; 416 already trade (shown as the market's own
values, never ranked); 144 pre-token left out as CEX (42), Liquid Staking
(38), Bridge (28), Canonical Bridge (15), versioned names (11),
wrapped/staked names (5), Liquid Restaking (3), Restaked BTC (2).

## How wrong the value can be

The fit is validated out of sample, and the numbers are printed in the
dashboard and in `board.json` — including the uncomfortable part:

- 5-fold out-of-sample (by slug order) on the snapshot's 128 live-token
  comps: **median absolute error 88.1%**, **28.1% of held-out FDVs within
  2×** of the prediction.
- The flat 0.25× baseline scores **88.7%** on the same folds.

FDV/TVL is wildly dispersed, so the multiple is a prior, not a prediction,
and the board says so instead of pretending otherwise. What the category
fit buys is differentiation across categories and an honest, checkable
method — plus farm plans with real costs and times, a planner, and a full
audit. One snapshot quirk: AUTOfinance carries `mcap_usd: -1`, so it is
excluded from the comps (128 live comps, not 129).

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Node 22.18 or later, standard library only. Two runs over the same snapshot
write the same bytes (verified by `tools/check.mjs`).

## Check it

```
node tools/check.mjs
```

Re-checks the gate's shape from the generated outputs (198 rows, 40/40
watchlist, ranks 1..198, nonincreasing implied values, farm steps 3–12 of
20–600 chars, dashboard source 29,041 bytes against the 65,536-byte dossier
text cap, no network addresses in the dashboard), proves the dashboard's
in-page farm plans and recomputation match `board.json` exactly on all
198 rows, and proves two runs write identical bytes. Current status:
**all checks pass**, including the screenshot-dependent dossier step —
20 checks, 3 of them the screenshot size checks.

## Screenshots

```
node tools/shot/shots.mjs
```

Takes the three 1440×900 screenshots with Playwright Chromium and writes
them to `screenshots/`, then re-run `main.ts` to rebuild `dossier.json`.
Done 8 Dec 2026: Playwright Chromium (chromium-1255) is installed and
`screenshots/` holds the three real renders (board, detail, filtered
Lending), 1440×900 each; `dossier.json` is built from them and
`tools/check.mjs` passes all 20 checks including the three screenshot
size checks.

## Submit it (needs Bos's approval — do not run yet)

1. Create a public GitHub repository under `sagabolt` (created after the
   competition opened, 14 Nov 2026), MIT license included, and push this
   directory at one commit. If the repo owner differs from the GitHub
   account signed in, add `.makefun/owner.json` with
   `{"wallet": "<Solana wallet linked to the account>"}`.
2. From the kit: `node <kit>/cli/makefun.mjs check --repo . --bundle transcripts.tar.gz`
   (fix what it rejects, then re-check).
3. Bundle the agent sessions that built the entry with the kit's CLI
   (`node <kit>/cli/makefun.mjs bundle`) and submit the repo + commit +
   bundle through make.fun. At most 5 submissions a day, 10 in all; the
   last submission before the deadline is the final entry.
4. After the deadline, a placed entry claims its reward in USDC on Solana
   from the bounty escrow.

## Layout

- `main.ts` — entrypoint: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the radar-7 model, the board builder, the farm plans,
  the snapshot parser, the validation and the audit.
- `vendor/makefun-board.ts` — make.fun's dossier library, as shipped in
  the kit (byte-identical).
- `dashboard/` — the static page (index.html, app.css, app.js), renders
  offline; the detail view recomputes each row in the page and confirms
  it matches `board.json`.
- `screenshots/` — board, detail view, filtered view (1440×900).
- `tools/check.mjs` — the independent verifier. `tools/shot/shots.mjs` —
  the screenshot capturer.
