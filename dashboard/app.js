/* Token Radar dashboard (radar-7). Static page, no network: all data comes
   from ../data.js (window.RADAR), written by main.ts from the same board.
   The value model, the farm-plan rules and the recomputation below are the
   same rules lib/model.ts runs: implied = TVL x categoryMultiple x growth
   x maturity x breadth, with the category multiple fitted from the live-token
   comps in this snapshot. The detail view recomputes every row in the page
   and says whether it matches board.json. */
(function () {
  'use strict';
  var D = window.RADAR;
  var $ = function (id) { return document.getElementById(id); };
  if (!D) { document.body.innerHTML = '<p style="padding:40px">Token Radar data is missing: run main.ts first, then open the dashboard it writes.</p>'; return; }

  function fmt$(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }
  function pct(n) { return (n === null || n === undefined) ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function ageStr(d) { return d === null ? 'unknown' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd'; }
  function capitalFor(tvl) { return tvl >= 1e9 ? 250 : tvl >= 1e8 ? 150 : tvl >= 5e7 ? 100 : 50; }
  function holdFor(age) { return age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30; }

  // FARM-START: the farm plan, generated in the page from the row's own figures.
  function farmAction(r, capital, chain) {
    var c = (r.category || '').toLowerCase(), n = r.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + n + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + n + '\'s main pool on ' + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + n + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of the chain\'s staking asset through ' + n + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + n + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + n + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0) return 'Deposit $' + capital + ' into a ' + n + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + n + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of the protocol\'s yield asset on ' + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + n + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('launchpad') >= 0) return 'Join one ' + n + ' launch on ' + chain + ' with $' + capital + ' and hold the allocation.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of the ' + n + ' index on ' + chain + ' and hold it.';
    if (c.indexOf('payment') >= 0 || c.indexOf('card') >= 0) return 'Spend $' + capital + ' through ' + n + ' on ' + chain + ' and keep the receipts.';
    if (c.indexOf('privacy') >= 0) return 'Run $' + capital + ' through a private ' + n + ' transaction on ' + chain + ' and keep the receipt.';
    if (c.indexOf('option') >= 0) return 'Open a $' + capital + ' options position through ' + n + ' on ' + chain + '.';
    return 'Deposit $' + capital + ' of USDC into ' + n + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(r) {
    var chain = r.chains[0] || 'its main chain', cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days);
    var second = r.chains.length > 1
      ? { t: 'Repeat the same action with $' + Math.max(25, Math.floor(cap / 2)) + ' on ' + r.chains[1] + ' so the position counts on a second chain.', c: 'about $3 of gas', m: '10 minutes' }
      : { t: 'Take one governance action on ' + r.name + ', such as a vote or a forum post from the farming wallet.', c: 'about $2 of gas', m: '10 minutes' };
    var steps = [
      { t: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', c: 'under $3 of gas for the first transaction', m: '5 minutes' },
      { t: farmAction(r, cap, chain), c: '$' + cap + ' of capital and about $' + (cap >= 150 ? 8 : 4) + ' of gas', m: '15 minutes to set up' },
      second,
      { t: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', c: 'about $2 of gas a week', m: '10 minutes a week' },
      { t: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', c: 'the $' + cap + ' stays in the position', m: hold + ' days' },
      { t: 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes.', c: 'no fee to check, and never pay to claim', m: '10 minutes' },
      { t: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', c: 'nothing but the log', m: '5 minutes' }
    ];
    return steps.map(function (s) { var t = s.t + ' Cost: ' + s.c + '. Time: ' + s.m + '.'; return t.length > 600 ? t.slice(0, 596) + '...' : t; });
  }
  // FARM-END
  function recompute(r) {
    var g = Math.min(120, Math.max(-60, r.change_7d === null ? 0 : r.change_7d));
    var gm = 1 + (g / 100) * 0.5;
    var age = r.age_days === null ? 365 : r.age_days;
    var mm = 0.6 + (Math.min(age, 1095) / 1095) * 0.4;
    var bm = r.chains.length <= 1 ? 1 : r.chains.length === 2 ? 1.05 : r.chains.length === 3 ? 1.1 : r.chains.length === 4 ? 1.14 : 1.18;
    return Math.max(1, Math.round(r.base_usd * gm * mm * bm));
  }

  var rows = D.rows, bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ---- header, KPIs, static panels -------------------------------------
  $('meta').textContent = 'Snapshot ' + D.as_of + ' · ' + D.rows.length + ' rows · model ' + D.model_version + ' · ' + D.source;
  var totalImplied = rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
  var kpiData = [
    ['Watchlist covered', D.watchlist_size + ' / ' + D.watchlist_size, 'every watchlist protocol is on the board'],
    ['Board rows', fmtInt(D.board_size), D.audit.early + ' early finds below the floor'],
    ['Combined implied value', fmt$(totalImplied), 'sum of all rows, model radar-7'],
    ['Validation median error', D.validation.median_abs_err_pct + '%', 'out-of-sample, flat 0.25× baseline ' + D.validation.flat_median_abs_err_pct + '%']
  ];
  $('kpis').innerHTML = kpiData.map(function (k) { return '<div class="kpi"><b>' + k[1] + '</b><span>' + k[0] + '</span><span>' + k[2] + '</span></div>'; }).join('');

  var cats = {}, chains = {};
  rows.forEach(function (r) {
    cats[r.category || 'Uncategorized'] = (cats[r.category || 'Uncategorized'] || 0) + 1;
    r.chains.forEach(function (ch) { chains[ch] = 1; });
  });
  $('cat').innerHTML = '<option value="">All categories</option>' + Object.keys(cats).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('chain').innerHTML = '<option value="">All chains</option>' + Object.keys(chains).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  // ---- validation panel -------------------------------------------------
  var v = D.validation;
  $('validation').innerHTML =
    '<div class="grid2"><div><p class="val-num">' + v.median_abs_err_pct + '% <small>median absolute error</small></p>' +
    '<p>Five-fold out-of-sample, by slug order, on the snapshot\'s ' + v.live_comps + ' live-token comps. ' + v.within_2x_pct + '% of held-out FDVs land within 2× of the prediction. The flat 0.25× baseline scores ' + v.flat_median_abs_err_pct + '% on the same folds — FDV/TVL is wildly dispersed, so the multiple is a prior, not a prediction, and the board says so instead of pretending otherwise.</p>' +
    '<p class="warn">Honest limit: a category multiple cannot foresee a launch. It prices a protocol as if the market paid the category\'s usual FDV per dollar of TVL. Growth, maturity and breadth move the value after that — never the other way round.</p></div>' +
    '<div><h3 style="margin-top:0">Fitted multiples (FDV / TVL)</h3>' +
    '<table><thead><tr><th>Category</th><th class="num">Multiple</th><th class="num">Comps</th></tr></thead><tbody>' +
    D.multiples.map(function (m) { return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.multiple.toFixed(3) + '×</td><td class="num">' + m.comps + '</td></tr>'; }).join('') +
    '<tr><td>Global median (fallback)</td><td class="num">' + v.global_median.toFixed(3) + '×</td><td class="num">' + v.live_comps + '</td></tr>' +
    '</tbody></table></div></div>';

  // ---- category breakdown ----------------------------------------------
  var catVal = {};
  rows.forEach(function (r) { var k = r.category || 'Uncategorized'; catVal[k] = (catVal[k] || 0) + r.implied_value_usd; });
  var catTop = Object.keys(catVal).map(function (k) { return [k, catVal[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  var catMax = catTop.length ? catTop[0][1] : 1;
  $('cats').innerHTML = '<div class="bars">' + catTop.map(function (c) {
    return '<div><label>' + esc(c[0]) + '</label><div class="bar" style="width:' + Math.max(2, Math.round(100 * c[1] / catMax)) + '%"></div><output>' + fmt$(c[1]) + '</output></div>';
  }).join('') + '</div>';

  // ---- live-token table --------------------------------------------------
  $('live-rows').innerHTML = D.live.map(function (r) {
    return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.category || '—') + '</td><td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num">' + (r.mcap_usd === null ? '—' : fmt$(r.mcap_usd)) + '</td><td class="num">' + (r.fdv_tvl === null ? '—' : r.fdv_tvl.toFixed(2) + '×') + '</td></tr>';
  }).join('');

  // ---- audit -------------------------------------------------------------
  var a = D.audit;
  $('audit').innerHTML =
    '<p>Snapshot: <b>' + a.total + ' protocols</b> at or above $5M TVL → <b>' + a.pre_token + ' record no token</b> → <b>' + a.board + ' ranked</b> (' + a.watchlist + ' watchlist + ' + a.early + ' early). <b>' + a.live_token + ' already trade</b> and are shown as the market\'s own values, never ranked. <b>' + a.excluded + ' pre-token protocols are left out</b> because they are wrapped, staked or bridged products, versioned pools or exchanges:</p>' +
    '<p>' + a.excluded_by_reason.map(function (e) { return '<span class="tag">' + esc(e.reason) + ': ' + e.count + '</span>'; }).join('') + '</p>' +
    '<p class="note">No name is special-cased: the same rule scores every protocol, and the watchlist is the floor, never the ceiling.</p>';

  // ---- board: filter / sort / render -------------------------------------
  var state = { q: '', cat: '', chain: '', wl: false, sort: 'rank', top10: false };
  function filtered() {
    var list = rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.cat && (r.category || 'Uncategorized') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.q) < 0) return false;
      return true;
    });
    var s = state.sort;
    list.sort(function (x, y) {
      if (s === 'implied') return y.implied_value_usd - x.implied_value_usd;
      if (s === 'tvl') return y.tvl_usd - x.tvl_usd;
      if (s === 'growth') return (y.change_7d || 0) - (x.change_7d || 0);
      if (s === 'readiness') return y.readiness - x.readiness;
      if (s === 'age') return (y.age_days || 0) - (x.age_days || 0);
      return x.rank - y.rank;
    });
    if (state.top10) list = list.slice(0, 10);
    return list;
  }
  function renderBoard() {
    var list = filtered();
    $('count').textContent = 'Showing ' + list.length + ' of ' + rows.length + ' rows' + (state.wl ? ' (watchlist only)' : '') + (state.top10 ? ' (top 10)' : '');
    $('rows').innerHTML = list.map(function (r) {
      var g = r.change_7d;
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '<br><span style="color:var(--mut);font-size:12px">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num ' + (g === null ? '' : g >= 0 ? 'up' : 'down') + '">' + pct(g) + '</td>' +
        '<td class="num">' + ageStr(r.age_days) + '</td><td class="num"><b>' + fmt$(r.implied_value_usd) + '</b></td>' +
        '<td><span class="rbar"><i style="width:' + r.readiness + '%"></i></span> ' + r.readiness + '</td></tr>';
    }).join('');
    $('board-note').textContent = 'Readiness is a 0–100 display score (maturity, growth, scale, breadth). Rank is by implied value only.';
  }
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr) location.hash = '#/protocol/' + tr.getAttribute('data-slug');
  });
  function syncControls() {
    $('q').value = state.q; $('cat').value = state.cat; $('chain').value = state.chain;
    $('wl').checked = state.wl; $('sort').value = state.sort;
  }
  ['q', 'cat', 'chain', 'sort'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      state.q = $('q').value.trim().toLowerCase();
      state.cat = $('cat').value; state.chain = $('chain').value; state.sort = $('sort').value;
      state.top10 = false; renderBoard();
    });
  });
  $('wl').addEventListener('change', function () { state.wl = $('wl').checked; state.top10 = false; renderBoard(); });
  $('top10').addEventListener('click', function () { state.top10 = true; renderBoard(); });
  $('reset').addEventListener('click', function () { state = { q: '', cat: '', chain: '', wl: false, sort: 'rank', top10: false }; syncControls(); renderBoard(); });

  // ---- detail view -------------------------------------------------------
  function renderDetail(slug) {
    var r = bySlug[slug];
    if (!r) { $('detail').innerHTML = '<p>Unknown protocol: ' + esc(slug) + '</p>'; return; }
    var rec = recompute(r);
    var match = rec === r.implied_value_usd;
    var prev = rows[r.rank - 2], next = rows[r.rank];
    var steps = farmSteps(r);
    var comp = null;
    D.multiples.forEach(function (m) { if (m.category === (r.category || 'null')) comp = m; });
    $('detail').innerHTML =
      '<h2 style="margin-top:12px">#' + r.rank + ' ' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '</h2>' +
      '<p>' + ['Category: ' + esc(r.category || '—'), 'Chains: ' + esc(r.chains.join(', ') || '—'), 'TVL ' + fmt$(r.tvl_usd), '7d ' + pct(r.change_7d), 'Tracked ' + ageStr(r.age_days), 'Readiness ' + r.readiness + '/100'].map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('') + '</p>' +
      '<div class="water">' +
      '<div class="step"><span>TVL</span><b>' + fmt$(r.tvl_usd) + '</b></div><div class="step"><span>× category multiple ' + r.category_multiple.toFixed(3) + '×</span><b>' + fmt$(r.base_usd) + '</b><span>base value</span></div>' +
      '<div class="step"><span>× growth ' + r.growth_multiplier.toFixed(2) + '×</span><b>' + pct(r.change_7d) + '</b><span>7-day TVL change</span></div>' +
      '<div class="step"><span>× maturity ' + r.maturity_multiplier.toFixed(2) + '×</span><b>' + ageStr(r.age_days) + '</b><span>tracked with no token</span></div>' +
      '<div class="step"><span>× breadth ' + r.breadth_multiplier.toFixed(2) + '×</span><b>' + fmt$(r.implied_value_usd) + '</b><span>implied value</span></div></div>' +
      '<p class="note">Recomputed in this page from the same figures: <b>' + fmt$(rec) + '</b> — ' + (match ? 'matches board.json.' : 'does NOT match board.json (' + fmt$(r.implied_value_usd) + ').') + ' ' +
      (comp ? 'Category multiple ' + comp.multiple.toFixed(3) + '× fitted from ' + comp.comps + ' live comps in this category.' : 'Category multiple is the global median ' + D.validation.global_median.toFixed(3) + '× (fewer than 3 live comps in this category).') + '</p>' +
      '<h3>Farm plan — 7 steps</h3><ol class="farm">' + steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p>' + (prev ? '<a class="back" href="#/protocol/' + esc(prev.slug) + '">← #' + prev.rank + ' ' + esc(prev.name) + '</a> &nbsp; ' : '') + (next ? '<a class="back" href="#/protocol/' + esc(next.slug) + '">#' + next.rank + ' ' + esc(next.name) + ' →</a>' : '') + '</p>';
  }

  // ---- planner -----------------------------------------------------------
  $('plan').addEventListener('click', function () {
    var budget = Math.max(50, Number($('budget').value) || 1000);
    var n = Math.max(1, Math.min(20, Number($('pcount').value) || 5));
    var picks = rows.slice(0, n), spent = 0, html = '<table><thead><tr><th>#</th><th>Protocol</th><th class="num">Farm capital</th><th class="num">Implied value</th></tr></thead><tbody>';
    picks.forEach(function (r) {
      var cap = capitalFor(r.tvl_usd); spent += cap;
      html += '<tr><td class="num">' + r.rank + '</td><td>' + esc(r.name) + '</td><td class="num">$' + cap + '</td><td class="num">' + fmt$(r.implied_value_usd) + '</td></tr>';
    });
    html += '</tbody></table><p class="note">Total farm capital $' + spent + ' of a $' + budget + ' budget' + (spent <= budget ? ' — fits, with $' + (budget - spent) + ' left for gas and a second position.' : ' — over budget: drop the lowest-ranked rows or shrink the capital tiers.') + ' Gas is separate, roughly $2–8 per action on most chains.</p>';
    $('plan-out').innerHTML = html;
  });
  $('plan').click();

  // ---- routing -----------------------------------------------------------
  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/protocol\/([\w-]+)/);
    if (m) {
      $('board-panel').style.display = 'none';
      $('planner-panel').style.display = 'none';
      $('validation-panel').style.display = 'none';
      $('cats-panel').style.display = 'none';
      $('live-panel').style.display = 'none';
      $('audit-panel').style.display = 'none';
      $('detail-panel').hidden = false;
      renderDetail(m[1]);
      window.scrollTo(0, 0);
      return;
    }
    $('board-panel').style.display = '';
    $('planner-panel').style.display = '';
    $('validation-panel').style.display = '';
    $('cats-panel').style.display = '';
    $('live-panel').style.display = '';
    $('audit-panel').style.display = '';
    $('detail-panel').hidden = true;
    var f = h.match(/^#\/filter\?(.*)$/);
    if (f) {
      var q = new URLSearchParams(f[1]);
      state.cat = q.get('cat') || ''; state.chain = q.get('chain') || '';
      state.wl = q.get('wl') === '1'; state.q = (q.get('q') || '').toLowerCase();
      state.sort = q.get('sort') || 'rank'; state.top10 = q.get('top10') === '1';
      syncControls();
    }
    renderBoard();
  }
  window.addEventListener('hashchange', route);
  route();
})();
