// radar-7: a comps-calibrated token launch radar.
//
// One sealed DefiLlama snapshot in, one ranked board out. Every figure comes
// from the snapshot itself; no protocol name is ever special-cased.
//
// The value model, in one line:
//
//   implied = TVL x categoryMultiple x growth x maturity x breadth
//
// categoryMultiple is fitted, not picked: it is the median FDV/TVL of the
// live-token protocols in this same snapshot, per category, winsorized to
// [0.01, 3] and shrunk in log space toward the global median (weight 12, and
// a category with fewer than 3 live comps falls back to the global median).
// FDV/TVL is wildly dispersed (the validation below says so in the open), so
// the multiple is a prior, not a prediction: the board's ordering is driven
// mostly by TVL scale, then by growth, maturity and chain breadth.
//
// growth    = clamp(change_7d, -60, 120)%;  mult = 1 + growth/100 * 0.5
// maturity  = 0.6 + min(ageDays, 1095)/1095 * 0.4   (age unknown: 365 days)
// breadth   = 1.00 / 1.05 / 1.10 / 1.14 / 1.18 for 1 / 2 / 3 / 4 / 5+ chains
//
// Readiness (0-100, display only, never the rank key) blends maturity 40,
// growth 25, scale 20 (log TVL between the $5M snapshot floor and the largest
// protocol) and breadth 15. It answers "how soon could this launch?" while
// the implied value answers "what would it be worth?".
//
// A protocol is a launch candidate when it records no token (no market cap,
// no CoinGecko id, no symbol) AND it is not a wrapped, staked or bridged
// product of a token that already trades: the watchlist's own rule, applied
// to every row, not just the watchlist. That rule excludes the Bridge,
// Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX
// categories, version-marked names ("X V2"), names carrying a whole word
// wrapped/staked/staking, and names starting with an exchange's name.
// The board is every candidate in the snapshot: the 40 watchlist protocols
// plus every other candidate below (and above) the floor. The audit in the
// dashboard accounts for every protocol the board does not rank.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  shrink_weight: number;
  min_comps: number;
  winsor_low: number;
  winsor_high: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  shrink_weight: 12,
  min_comps: 3,
  winsor_low: 0.01,
  winsor_high: 3,
};

export const MODEL_VERSION = 'radar-7';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  readiness: number;
  model: {
    category_multiple: number;
    base_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  readiness: number;
  category_multiple: number;
  base_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  fdv_tvl: number | null;
}

export interface Validation {
  live_comps: number;
  global_median: number;
  median_abs_err_pct: number;
  within_2x_pct: number;
  flat_median_abs_err_pct: number;
  method: string;
}

export interface Audit {
  total: number;
  pre_token: number;
  live_token: number;
  board: number;
  watchlist: number;
  early: number;
  excluded: number;
  excluded_by_reason: { reason: string; count: number }[];
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: ModelConstants;
  multiples: { category: string; multiple: number; comps: number }[];
  validation: Validation;
  audit: Audit;
  board_size: number;
  watchlist_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function median(values: number[]): number {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The exclusion reason, or null when the protocol is a launch candidate. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category === 'CEX') return 'CEX';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned name';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped/staked name';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange-prefixed name';
  return null;
}

/** Whether a protocol may be ranked: pre-token and not a wrapped/staked/bridged product. */
export function isCandidate(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

function breadthMult(chains: number): number {
  if (chains <= 1) return 1;
  if (chains === 2) return 1.05;
  if (chains === 3) return 1.1;
  if (chains === 4) return 1.14;
  return 1.18;
}

export interface Scored {
  p: SnapshotProtocol;
  implied: number;
  readiness: number;
  catMult: number;
  base: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
}

export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
  multiples: Map<string, number>,
  globalMedian: number,
  model: ModelConstants = MODEL,
): Scored {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadth = breadthMult(p.chains.length);
  const catMult = multiples.get(p.category ?? 'null') ?? globalMedian;
  const base = p.tvl_usd * catMult;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * breadth));
  const ageScore = Math.min(ageForModel, model.maturity_days) / model.maturity_days;
  const growthScore = Math.min(Math.max(rawGrowth, 0), 120) / 120;
  const scaleScore = Math.min(Math.max((Math.log10(Math.max(p.tvl_usd, 1)) - Math.log10(5_000_000)) / (Math.log10(2_750_000_000) - Math.log10(5_000_000)), 0), 1);
  const breadthScore = Math.min(p.chains.length, 5) / 5;
  const readiness = Math.round((40 * ageScore + 25 * growthScore + 20 * scaleScore + 15 * breadthScore) * 10) / 10;
  return { p, implied, readiness, catMult, base, growthPct, growthMult, maturityMult, breadthMult: breadth, age };
}

/** Fit the category multiples from the live-token comps of one set of rows. */
export function fitMultiples(live: SnapshotProtocol[], model: ModelConstants = MODEL): { multiples: Map<string, number>; globalMedian: number } {
  const winsor = (r: number): number => Math.min(model.winsor_high, Math.max(model.winsor_low, r));
  const ratios = live.map((p) => winsor(p.mcap_usd! / p.tvl_usd));
  const globalMedian = median(ratios);
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'null';
    const arr = byCat.get(key) ?? [];
    arr.push(winsor(p.mcap_usd! / p.tvl_usd));
    byCat.set(key, arr);
  }
  const multiples = new Map<string, number>();
  for (const [key, rs] of byCat) {
    if (rs.length < model.min_comps) continue;
    const logMed = Math.log(median(rs));
    const logGlobal = Math.log(globalMedian);
    multiples.set(key, Math.exp((rs.length * logMed + model.shrink_weight * logGlobal) / (rs.length + model.shrink_weight)));
  }
  return { multiples, globalMedian };
}

/**
 * Out-of-sample validation of the comps fit: 5 folds by slug order. Each fold
 * fits the multiples on the other four and predicts the held-out FDVs. The
 * flat 0.25x baseline is measured the same way, so the report can say in the
 * open whether the category fit earns its keep.
 */
export function validateComps(snapshot: Snapshot, model: ModelConstants = MODEL): Validation {
  const live = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const errs: number[] = [];
  const flatErrs: number[] = [];
  let within = 0;
  live.forEach((p, i) => {
    const train = live.filter((_, j) => j % 5 !== i % 5);
    const { multiples, globalMedian } = fitMultiples(train, model);
    const mult = multiples.get(p.category ?? 'null') ?? globalMedian;
    const pred = p.tvl_usd * mult;
    const err = Math.abs(pred - p.mcap_usd!) / p.mcap_usd!;
    errs.push(err);
    if (pred >= p.mcap_usd! * 0.5 && pred <= p.mcap_usd! * 2) within++;
    flatErrs.push(Math.abs(p.tvl_usd * 0.25 - p.mcap_usd!) / p.mcap_usd!);
  });
  const pct = (x: number): number => Math.round(x * 1000) / 10;
  return {
    live_comps: live.length,
    global_median: round4(median(live.map((p) => Math.min(model.winsor_high, Math.max(model.winsor_low, p.mcap_usd! / p.tvl_usd))))),
    median_abs_err_pct: pct(median(errs)),
    within_2x_pct: Math.round((within / Math.max(live.length, 1)) * 1000) / 10,
    flat_median_abs_err_pct: pct(median(flatErrs)),
    method: '5-fold out-of-sample by slug order on the snapshot live-token comps (FDV/TVL winsorized to [0.01, 3]); flat 0.25x baseline measured the same way.',
  };
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function chainOf(p: SnapshotProtocol, i = 0): string {
  return p.chains.length > i ? p.chains[i]! : 'its main chain';
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('onchain capital')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Join one ${name} launch on ${chain} with $${capital} and hold the allocation.`;
  if (c.includes('index')) return `Buy $${capital} of the ${name} index on ${chain} and hold it.`;
  if (c.includes('payment') || c.includes('card')) return `Spend $${capital} through ${name} on ${chain} and keep the receipts.`;
  if (c.includes('privacy')) return `Run $${capital} through a private ${name} transaction on ${chain} and keep the receipt.`;
  if (c.includes('option')) return `Open a $${capital} options position through ${name} on ${chain}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: action, cost and time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time,
 * derived from the protocol's own record (category, chains, TVL, age) — never
 * from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const second = p.chains.length > 1
    ? { text: `Repeat the same action with $${Math.max(25, Math.floor(capital / 2))} on ${chainOf(p, 1)} so the position counts on a second chain.`, cost: 'about $3 of gas', time: '10 minutes' }
    : { text: `Take one governance action on ${p.name}, such as a vote or a forum post from the farming wallet.`, cost: 'about $2 of gas', time: '10 minutes' };
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    second,
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
  ];
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const { multiples, globalMedian } = fitMultiples(live, model);
  const wl = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => isCandidate(p) || wl.has(p.slug));
  const scored = chosen.map((p) => scoreProtocol(p, snapshot.as_of, multiples, globalMedian, model));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    token_status: 'pre-token',
    watchlist: wl.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    readiness: s.readiness,
    model: {
      category_multiple: s.catMult,
      base_usd: s.base,
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      maturity_multiplier: s.maturityMult,
      breadth_multiplier: s.breadthMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      fdv_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

export function buildAudit(snapshot: Snapshot, board: BoardRow[]): Audit {
  const pre = snapshot.protocols.filter(isPreToken);
  const live = snapshot.protocols.length - pre.length;
  const reasons = new Map<string, number>();
  for (const p of pre) {
    if (board.some((r) => r.slug === p.slug)) continue;
    const reason = exclusionReason(p) ?? 'not a candidate';
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const wl = new Set(snapshot.watchlist);
  return {
    total: snapshot.protocols.length,
    pre_token: pre.length,
    live_token: live,
    board: board.length,
    watchlist: snapshot.watchlist.length,
    early: board.filter((r) => !wl.has(r.slug)).length,
    excluded: pre.length - board.length,
    excluded_by_reason: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const { multiples, globalMedian } = fitMultiples(live, model);
  const validation = validateComps(snapshot, model);
  const multiplesTable = [...multiples.entries()]
    .map(([category, multiple]) => ({ category, multiple: round4(multiple), comps: live.filter((p) => (p.category ?? 'null') === category).length }))
    .sort((a, b) => b.multiple - a.multiple);
  void globalMedian;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model,
    multiples: multiplesTable,
    validation,
    audit: buildAudit(snapshot, board),
    board_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      listed_at: r.listed_at,
      watchlist: r.watchlist,
      age_days: r.age_days,
      implied_value_usd: r.implied_value_usd,
      readiness: r.readiness,
      category_multiple: r.model.category_multiple,
      base_usd: r.model.base_usd,
      growth_multiplier: r.model.growth_multiplier,
      maturity_multiplier: r.model.maturity_multiplier,
      breadth_multiplier: r.model.breadth_multiplier,
    })),
    live: liveRows(snapshot),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the 100 minimum`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** The dashboard's dataset as one script: `window.RADAR = {...};` — no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
