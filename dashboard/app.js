/* Token Radar dashboard logic: filter, sort, detail view and the model sandbox.
 * The data comes from data.js (window.RADAR), written by main.ts from the same board
 * as board.json, so the page and the submitted board can never disagree. No network:
 * every value on this page was computed from the sealed snapshot before it was written. */
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.querySelector('main').textContent = 'No radar data loaded.'; return; }

  var $ = function (s) { return document.querySelector(s); };
  var rows = D.rows.slice();
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });
  var watchSet = {};
  (D.watchlist || []).forEach(function (s) { watchSet[s] = true; });
  // The watchlist slugs are the board rows' own: a row is on the watchlist when its TVL
  // reaches the floor and it passed the same exclusion rule the house list used.
  var watchRows = rows.filter(function (r) { return r.tvl_usd >= D.floor_usd; });

  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function moneyFull(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return s;
  }
  function cls(v) { return v === null ? '' : (v > 0 ? 'pos' : (v < 0 ? 'neg' : '')); }
  function ageText(a) {
    if (a === null || a === undefined) return '—';
    if (a < 365) return a + 'd';
    return (a / 365).toFixed(1) + 'y';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---- header ---- */
  $('#meta').innerHTML =
    '<b>' + D.board_size + ' protocols ranked</b>' +
    D.watchlist_size + ' on the watchlist · ' + D.early_size + ' found below the floor<br>' +
    'Snapshot ' + esc(D.as_of) + ' · floor ' + money(D.floor_usd) + ' TVL · model ' + esc(D.model_version);

  $('#foot').textContent =
    'Source: ' + D.source + '. Implied values are this radar\u2019s own claim, built only from the ' +
    'snapshot\u2019s TVL, seven-day growth and age; a protocol records no token, which never proves ' +
    'it has none. Nothing on this page fetches the network.';

  /* ---- filter controls ---- */
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  var catSel = $('#cat'), chainSel = $('#chain');
  cats.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o); });
  chains.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o); });

  /* ---- tabs ---- */
  var tabs = document.querySelectorAll('.tabs button');
  function show(view) {
    tabs.forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view); }); });

  /* ---- board ---- */
  var state = { q: '', cat: '', chain: '', watch: false, sort: 'rank', gw: 0.5 };
  var detailSlug = null;

  function impliedWith(r, gw) {
    var g = r.change_7d === null ? 0 : Math.min(D.model.growth_cap, Math.max(D.model.growth_floor, r.change_7d));
    return Math.max(1, Math.round(r.tvl_usd * r.comparable_multiple * (1 + (g / 100) * gw) * r.maturity_multiplier));
  }

  function filtered() {
    var list = rows.filter(function (r) {
      if (state.watch && r.tvl_usd < D.floor_usd) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var gw = state.gw;
    if (gw !== D.model.growth_weight) {
      list = list.map(function (r) { var c = Object.assign({}, r); c.implied_value_usd = impliedWith(r, gw); return c; });
    }
    var k = state.sort;
    list.sort(function (a, b) {
      if (k === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (k === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (k === 'age') return (b.age_days || 0) - (a.age_days || 0);
      if (k === 'name') return a.name.localeCompare(b.name);
      return a.rank - b.rank;
    });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    var tb = document.querySelector('#board tbody');
    tb.innerHTML = '';
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      if (r.slug === detailSlug) tr.className = 'sel';
      var onWatch = r.tvl_usd >= D.floor_usd;
      tr.innerHTML =
        '<td class="mono">' + r.rank + '</td>' +
        '<td><strong>' + esc(r.name) + '</strong>' + (onWatch ? '<span class="pill">watchlist</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc((r.chains || []).slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num mono">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + cls(r.change_7d) + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td>' +
        '<td class="num mono"><strong>' + money(r.implied_value_usd) + '</strong></td>';
      tr.addEventListener('click', function () { showDetail(r.slug); });
      tb.appendChild(tr);
    });
    $('#count').textContent = list.length + ' of ' + rows.length + ' protocols shown' +
      (state.gw !== D.model.growth_weight ? ' · sandbox growth weight ' + state.gw.toFixed(2) + ' (submitted board uses ' + D.model.growth_weight.toFixed(2) + ')' : '');
  }

  /* ---- detail view ---- */
  function showDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    detailSlug = slug;
    var d = $('#detail');
    var g = r.change_7d === null ? 0 : Math.min(D.model.growth_cap, Math.max(D.model.growth_floor, r.change_7d));
    var base = r.tvl_usd * r.comparable_multiple;
    var steps = (r.farm_steps || []).map(function (s) {
      var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      if (!m) return '<li>' + esc(s) + '</li>';
      return '<li>' + esc(m[1]) + '<br><span class="cost">Cost: ' + esc(m[2]) + ' · Time: ' + esc(m[3]) + '</span></li>';
    }).join('');
    d.innerHTML =
      '<h2>#' + r.rank + ' — ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc((r.chains || []).join(', ') || 'no chain listed') +
      ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · records no token</p>' +
      '<dl class="kv">' +
      '<div><dt>Implied value</dt><dd>' + moneyFull(r.implied_value_usd) + '</dd></div>' +
      '<div><dt>TVL</dt><dd>' + moneyFull(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7-day TVL change</dt><dd class="' + cls(r.change_7d) + '">' + pct(r.change_7d) + '</dd></div>' +
      '<div><dt>Age</dt><dd>' + ageText(r.age_days) + '</dd></div>' +
      '<div><dt>Comparable multiple</dt><dd>' + r.comparable_multiple.toFixed(2) + '×</dd></div>' +
      '</dl>' +
      '<h3>How the value is built</h3>' +
      '<div class="math">' + moneyFull(r.tvl_usd) + ' TVL × ' + r.comparable_multiple.toFixed(2) +
      ' comparable multiple = ' + moneyFull(base) + '\n' +
      '× ' + r.growth_multiplier.toFixed(2) + ' growth (7d ' + pct(g) + ' at weight ' + D.model.growth_weight + ')' +
      ' × ' + r.maturity_multiplier.toFixed(2) + ' maturity (' + (r.age_days === null ? 'age unknown, 365 days assumed' : r.age_days + ' days tracked') + ')' +
      '\n= ' + moneyFull(r.implied_value_usd) + ' implied value</div>' +
      '<h3>Farm plan — six steps, capital at risk stated up front</h3>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="lede">This plan positions a reader before a launch that may never come. The snapshot ' +
      'records no token for ' + esc(r.name) + '; that is not proof it has none, and no step here ' +
      'promises one.</p>';
    d.hidden = false;
    renderBoard();
    d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---- live view ---- */
  (function () {
    var tb = document.querySelector('#live tbody');
    D.live.forEach(function (p) {
      var tr = document.createElement('tr');
      var ratio = (p.mcap_usd && p.tvl_usd) ? (p.mcap_usd / p.tvl_usd).toFixed(2) + '×' : '—';
      tr.innerHTML =
        '<td><strong>' + esc(p.name) + '</strong></td><td>' + esc(p.category || '—') + '</td>' +
        '<td class="num mono">' + money(p.tvl_usd) + '</td>' +
        '<td class="num mono">' + (p.mcap_usd ? money(p.mcap_usd) : '—') + '</td>' +
        '<td class="num mono">' + ratio + '</td>' +
        '<td class="num ' + cls(p.change_7d) + '">' + pct(p.change_7d) + '</td>';
      tb.appendChild(tr);
    });
  })();

  /* ---- model view ---- */
  (function () {
    var tb = document.querySelector('#cats tbody');
    D.categories.forEach(function (c) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + esc(c.category) + '</td>' +
        '<td class="num">' + c.live_n + '</td>' +
        '<td class="num mono">' + (c.raw_median === null ? '—' : c.raw_median.toFixed(3) + '×') + '</td>' +
        '<td class="num mono"><strong>' + c.multiple.toFixed(3) + '×</strong></td>';
      tb.appendChild(tr);
    });
  })();

  /* ---- controls ---- */
  $('#q').addEventListener('input', function (e) { state.q = e.target.value.trim(); renderBoard(); });
  catSel.addEventListener('change', function (e) { state.cat = e.target.value; renderBoard(); });
  chainSel.addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  $('#watch').addEventListener('change', function (e) { state.watch = e.target.checked; renderBoard(); });
  $('#sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); });
  var gw = $('#gw');
  gw.addEventListener('input', function () {
    state.gw = parseFloat(gw.value);
    $('#gw-out').textContent = state.gw.toFixed(2);
    renderBoard();
  });
  document.querySelectorAll('#board thead th').forEach(function (th) {
    th.addEventListener('click', function () {
      var map = { rank: 'rank', name: 'name', tvl: 'tvl', growth: 'growth', age: 'age' };
      if (map[th.dataset.k]) { state.sort = map[th.dataset.k]; $('#sort').value = state.sort; renderBoard(); }
    });
  });

  /* ---- deep links for screenshots: #detail=<slug>, #filter=category:<name> ---- */
  function applyHash() {
    var h = location.hash || '';
    var m = h.match(/detail=([^&]+)/);
    var f = h.match(/filter=category:([^&]+)/);
    if (f) { state.cat = decodeURIComponent(f[1]); catSel.value = state.cat; }
    renderBoard();
    if (m) showDetail(decodeURIComponent(m[1]));
  }

  renderBoard();
  applyHash();
})();
