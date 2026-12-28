// app/v3/char.js: the v3 page's character pane (2026-12-21, user: "the gear selection panel should mimic wow character
// pane in game and should be the main focus"; mockup: mockups/ux-v3.html, which the user asked for "for real").
// It is its own drawing, not a restyle of layout M's gear card: slots down the left and right like the in-game pane, weapons
// along the bottom, your race, build, DPS and gear stats in the middle, every build in your gear at the side, and an item
// picker that slides in sorted by DPS gain. All gear changes go through app.js (WL.APP.gbPutOn / gbChanged / gbSwitch),
// so keeping, the Sheet, "results are old", gear sets and Pre-BiS → Custom stay app.js's. M's gear card (#gearTop) is not
// removed: it folds under "More gear tools" (gear codes, the armory, gear modes, optimizer, trinket timing).
//
// Numbers: the DPS is the last Sim!'s row for this build and race. While the setup has changed since then it is an
// estimate: that row plus the run's stat weights times how your gear sheet moved (spell power split into Shadow / Fire by
// the build's own spell damage). Before any run the shipped weights (data/default-results.js) stand in.
(function () {
  'use strict';
  if (!(window.WL && WL.NEWUI)) return;
  var N = WL.NEWUI, A = null;
  var SLOTS_L = ['head', 'neck', 'shoulder', 'back', 'chest', 'shirt', 'tabard', 'wrist'];
  var SLOTS_R = ['hands', 'waist', 'legs', 'feet', 'finger1', 'finger2', 'trinket1', 'trinket2'];
  var SLOTS_W = ['mainHand', 'offHand', 'ranged'];
  var LABEL = { head: 'Head', neck: 'Neck', shoulder: 'Shoulder', back: 'Back', chest: 'Chest', shirt: 'Shirt', tabard: 'Tabard',
    wrist: 'Wrist', hands: 'Hands', waist: 'Waist', legs: 'Legs', feet: 'Feet', finger1: 'Ring', finger2: 'Ring',
    trinket1: 'Trinket', trinket2: 'Trinket', mainHand: 'Main hand', offHand: 'Off hand', ranged: 'Wand' };
  var TYPES = { finger1: ['finger'], finger2: ['finger'], trinket1: ['trinket'], trinket2: ['trinket'],
    mainHand: ['mainHand', 'oneHand', 'twoHand'], offHand: ['offHand'] };
  // The one stat table (user: "just one stat table, that takes everything into account - gear and buffs", with a toggle
  // to gear only, total the default). Rows and totals are app.js's Stats card (TOTAL_ROWS, painted live into #tv_<key>
  // by renderTotals, so they follow every gear, buff and consumable change without a Sim!). Gear only uses the same
  // formulas as that card's Sheet column; the school rows include plain spell power in both, as the card's do.
  var STATS = [
    ['sp', 'Spell power', '', function (g) { return g.sp; }],
    ['shadowSp', 'Shadow spell power', '', function (g) { return (g.sp || 0) + (g.shadowSp || 0); }],
    ['fireSp', 'Fire spell power', '', function (g) { return (g.sp || 0) + (g.fireSp || 0); }],
    ['hitPct', 'Hit', '%', function (g) { return g.hitPct; }], ['critPct', 'Crit', '%', function (g) { return g.critPct; }],
    ['hastePct', 'Haste', '%', function (g) { return g.hastePct; }], ['int', 'Intellect', '', function (g) { return g.int; }],
    ['spi', 'Spirit', '', function (g) { return g.spi; }], ['sta', 'Stamina', '', function (g) { return g.sta; }],
    ['mp5', 'MP5', '', function (g) { return g.mp5; }], ['pierce', 'Spell Pierce', '', function (g) { return g.pierce; }],
    ['spellPen', 'Spell Penetration', '', function (g) { return g.spellPen; }],
    // gear has no mana or health of its own: these are what its Intellect and Stamina add (engine/stats.js: 15 mana per
    // Intellect, cfg.combat.manaPerInt; 15 health per Stamina), shown as "+" so they do not read as the whole pool
    ['maxMana', 'Maximum mana', '', function (g) { return (g.int || 0) * ((A.cfg.combat || {}).manaPerInt || 15); }, 'From your gear\'s Intellect: 15 mana per point'],
    ['maxHealth', 'Maximum health', '', function (g) { return (g.sta || 0) * 15; }, 'From your gear\'s Stamina: 15 health per point']];
  // The main-hand list's weapon filter (user: "a filter for 1h, 2h or both, as check boxes"): one-hand weapons (the
  // mainHand and oneHand item slots) and two-hand weapons (twoHand, the staves). Both on by default; kept in this browser.
  var hands = { one: true, two: true };
  try { var hk = JSON.parse(localStorage.getItem('wfs.v3hands') || 'null'); if (hk && typeof hk === 'object') hands = { one: hk.one !== false, two: hk.two !== false }; } catch (e) { /* storage blocked or bad: both */ }
  function handOk(it) { return it.slot === 'twoHand' ? hands.two : (it.slot === 'mainHand' || it.slot === 'oneHand') ? hands.one : true; }
  var phase = WL.PHASE_NOW || 0;   // 0 = all items
  try { var ph = localStorage.getItem('wfs.v3phase'); if (ph != null && (WL.PHASE_CHOICES || []).some(function (c) { return String(c.v) === ph; })) phase = +ph; } catch (e) { /* storage blocked: the phase now */ }
  var ptab = 'items';   // the picker's tab: items | ench
  var gearOnly = false, statsRace = null;
  try { gearOnly = localStorage.getItem('wfs.v3statsGear') === '1'; } catch (e) { /* storage blocked: totals */ }
  var SHORT = { sp: 'SP', shadowSp: 'Shadow', fireSp: 'Fire', hitPct: 'Hit', critPct: 'Crit', hastePct: 'Haste', int: 'Int',
    spi: 'Spi', sta: 'Sta', mp5: 'MP5', pierce: 'Pierce', spellPen: 'Pen' };
  var QCLASS = { poor: 'gbq0', uncommon: 'q2', rare: 'q3', epic: 'q4', legendary: 'q5' };   // base.css's theme colours
  var MODE = { p1Bis: 'Phase 1 BiS', preBis: 'Realistic Pre-BiS', maxBis: 'Max Pre-BiS' };
  var picking = null, buildKey = null, queued = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function typesOf(s) { return TYPES[s] || [s]; }
  function gearB() { return (A && A.cfg && A.cfg.gearBuilder) || { slots: {}, enchants: {} }; }

  // A slot's entry ({ id } or { custom }) as { name, stats, quality, icon }.
  function itemOf(e) {
    if (!e) return null;
    if (e.custom) return { name: e.custom.name || 'Your own item', stats: e.custom.stats || {}, quality: e.custom.quality || 'common', icon: null, from: 'typed in' };
    return WL.ITEMS[e.id] || null;
  }
  function enchantOf(e) {
    if (!e) return null;
    if (e.custom) return { name: e.custom.name || 'Your own enchant', stats: e.custom.stats || {} };
    return (WL.ENCHANTS || {})[e.id] || null;
  }
  // The game's own name of an enchant whose data name is only its stats (user: "Enchant 2H Weapon - Spellblasting is the
  // actual name. In the app it's listed as +65 Spell Power"): shown before the stats, and the search finds it.
  var ENCH_GAME_NAME = { 7662: 'Spellblasting' };
  function enchName(id, en) { var n = ENCH_GAME_NAME[+id]; return n ? n + ' (' + en.name + ')' : en.name; }
  function iconHtml(it) {
    var I = WL.ITEM_ICONS;
    if (!it || it.icon == null || !I) return '<span class="v3ic empty"></span>';
    var x = (it.icon % I.cols) * I.size, y = Math.floor(it.icon / I.cols) * I.size;
    return '<span class="v3ic ' + (QCLASS[it.quality] || '') + '" style="background-image:url(' + I.file + ');background-position:-' + x + 'px -' + y + 'px"></span>';
  }
  function statLine(st) {
    return Object.keys(st || {}).map(function (k) { return st[k] + (/Pct$/.test(k) ? '%' : '') + ' ' + (SHORT[k] || k); }).join(' · ');
  }

  // ---------- numbers ----------
  function chosenRace() {
    var v = $('myRace') ? $('myRace').value : '';
    return WL.RACES && WL.RACES[v] ? v : null;                     // otherwise: each build's best race
  }
  function builds() {
    var seen = {}, out = [];
    (A.results || []).forEach(function (r) { var b = r.build; if (b && !seen[b.key]) { seen[b.key] = 1; out.push(b); } });
    return out.length ? out : WL.BUILDS;
  }
  function rowFor(k) {
    var race = chosenRace(), best = null;
    (A.results || []).forEach(function (r) {
      if (!r.build || r.build.key !== k || r.race === 'none') return;
      if (race) { if (r.race === race) best = r; }
      else if (!best || r.dps > best.dps) best = r;
    });
    return best;
  }
  // The build's stat weights in DPS per point. Shadow / Fire spell power count as spell power times that school's share
  // of ALL the build's damage (app.js's gbShareOf: pet, items and the like are in the total), as WL.gearValue does, so
  // the picker, the gear-change estimate, Upgrades and the sixtyupgrades weights agree.
  function weightsFor(k) {
    var W = (A.weights || {})[k] || ((WL.DEFAULT_RESULTS || {}).weights || {})[k];
    if (!W || !W.w) return null;
    var w = W.w, sp = w.sp || 0, share = (A.gbShareOf && A.gbShareOf(k)) || {};
    return { sp: sp, shadowSp: sp * (share.shadow || 0), fireSp: sp * (share.fire || 0),
      hitPct: w.hitPct || 0, critPct: w.critPct || 0, hastePct: w.hastePct || 0, int: w.int || 0, pierce: w.pierce || 0,
      spellPen: w.spellPen || 0, sta: w.sta || 0, spi: w.spi || 0, mp5: w.mp5 || 0 };
  }
  function value(st, w) { return Object.keys(st || {}).reduce(function (s, k) { return s + (w[k] || 0) * (+st[k] || 0); }, 0); }
  // An enchant entry's worth: a listed enchant ({ id }) by WL.ENCHANTS, one you typed in ({ custom }) by its own stats.
  function enchVal(entry, w) { var e = WL.gearEnchant(entry); return e ? value(e.stats, w) : 0; }
  // { dps, exact, row } for build k in the gear you wear now.
  function estimate(k) {
    var row = rowFor(k);
    if (!row) return null;
    if (!A.dirty) return { dps: row.dps, exact: true, row: row };
    // In a gear mode (Phase 1 BiS and the like) every build fights in its OWN list, while cfg.gear holds only the list of
    // the build on show: WL.cfgFor (the engine's own step) gives each build the gear it was simmed in, and the gear it
    // would fight in now (its list again, or your own gear once a slot change made it Custom). Outside a gear mode it
    // hands back the config as it is, so this is cfg.gear − runCfg.gear as before.
    var w = weightsFor(k), b = row.build, d = {};
    if (!w) return { dps: row.dps, exact: false, row: row };
    var now = WL.cfgFor(b, A.cfg).gear || {}, then = (A.runCfg && WL.cfgFor(b, A.runCfg).gear) || {};
    Object.keys(w).forEach(function (s) { d[s] = (+now[s] || 0) - (+then[s] || 0); });
    // cfg.gear.critPct is the sheet total, which holds the crit your Intellect gives (engine/stats.js), while the Int
    // weight was measured with that crit in it (a weight run adds Int on top of the sheet, and the engine turns it into
    // crit): without this the crit from a change in Int counted twice.
    if (d.int && d.critPct != null) d.critPct -= d.int * ((A.cfg.combat || {}).critPerInt || 0);
    return { dps: row.dps + value(d, w), exact: false, row: row };
  }

  // ---------- drawing ----------
  // An item's name as a link to its Wowhead Forever page: hovering it shows Wowhead's tooltip (user: "we would also want
  // wowhead linked tooltips"; the script is loaded by v3.html, see tools/build-new-html.js). tabindex -1: the slot or
  // row around it is what the keyboard reaches; the link is for the mouse.
  function whHref(ref) { return 'https://www.wowhead.com/forever/' + ref; }   // ref: item=<id>, or an enchant's spell=<id> / item=<id> (WL.ENCHANTS .wh)
  function whA(ref, inner) { return '<a class="v3wh" href="' + whHref(ref) + '" target="_blank" rel="noopener" tabindex="-1">' + inner + '</a>'; }
  // Only a real item id gets a link: an item you typed in yourself ({ custom }) has none, and "item=NaN" leads nowhere.
  function whItem(id, inner) { return +id > 0 ? whA('item=' + (+id), inner) : inner; }
  function whName(id, it) { return whItem(id, esc(it.name)); }
  function entryId(e) { return e && (e.custom ? e.custom.id : e.id); }   // an imported item typed in may carry its id
  // A plain click on a name does what the slot or row does (the link must not take you away); with Ctrl / Cmd / Shift
  // the browser opens Wowhead and the pane does nothing.
  function whClick(e) {
    var a = e.target.closest && e.target.closest('a.v3wh');
    if (!a) return false;
    if (e.ctrlKey || e.metaKey || e.shiftKey) return true;
    e.preventDefault();
    return false;
  }

  // Writes a list that holds Wowhead links. Only when it changed: a link replaced under the mouse never gets its
  // mouseout, so Wowhead's tooltip would stay on screen (seen in Edge). When it did change, the hovered link says
  // goodbye first, so its tooltip hides.
  function setHtml(el, html) {
    if (!el || el._v3html === html) return;
    var hov = el.querySelector('a.v3wh:hover');
    if (hov) hov.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
    el._v3html = html;
    el.innerHTML = html;
  }

  // ---------- biome gear: an item whose effect depends on the fight's zone (WL.TRINKET_FX / WL.ITEM_FX: zones,
  // durZones, castsZones on its equip, use or proc). Its zone shows under it, highlighted when the fight is set there,
  // greyed when not (user). ----------
  function fxOf(id) { return (WL.TRINKET_FX || {})[id] || (WL.ITEM_FX || {})[id] || null; }
  function zonesOf(id) {
    var f = fxOf(id), ks = [];
    if (f) ['equip', 'use', 'proc'].forEach(function (k) {
      var o = f[k];
      if (o) ['zones', 'durZones', 'castsZones'].forEach(function (z) { if (o[z]) Object.keys(o[z]).forEach(function (x) { if (ks.indexOf(x) < 0) ks.push(x); }); });
    });
    return ks;
  }
  function zoneName(k) { var z = (WL.ZONE_TYPES || []).filter(function (x) { return x.key === k; })[0]; return z ? z.name : k; }
  function zoneOn(k) { return WL.inZone(A.cfg, k); }
  function zoneTag(id, text) {
    var ks = zonesOf(id);
    if (!ks.length) return '';
    var on = ks.some(zoneOn);
    return '<span class="v3zone ' + (on ? 'on' : 'off') + '" role="button" tabindex="0" data-v3zones="' + esc(ks.join(',')) + '" title="' +
      (on ? 'Counts: the fight is set here. Click to take these zones off the fight.' : 'Does not count: the fight is not set here. Click to set the fight in these zones.') + '">' +
      esc(text || ks.map(zoneName).join(' & ')) + '</span>';
  }
  // A zone tag's click: its zones on (or, when it already counts, off) in the fight (user: "clicking the crossed out bonus
  // zone ... activates those zones"). Through #zone, so app.js reads it as any other change.
  // The fight's zones, set through app.js's hidden #zone (Xn's round 394: comma-joined keys, read on its change); its tick
  // boxes in #zoneMenu follow, so his drop-down shows the same zones if it is ever opened.
  function setZones(keys) {
    var box = $('zone');
    if (!box) return;
    box.value = WL.kindValue(WL.ZONE_TYPES, keys);
    var on = WL.kindList(box.value);
    Array.prototype.forEach.call(document.querySelectorAll('#zoneMenu [data-mkind]'), function (x) { x.checked = on.indexOf(x.getAttribute('data-mkind').split(':')[1]) >= 0; });
    box.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function toggleZones(keys, on) {
    var box = $('zone');
    if (!box) return;
    var cur = WL.kindList(box.value).filter(function (k) { return keys.indexOf(k) < 0; });
    setZones(on ? cur.concat(keys) : cur);
  }
  // The stats to value an item on: a trinket whose bonus needs a zone (equip.zones) counts it only when the fight is there
  // (WL.ITEMS' stats always count it, as Wowhead's list does; the trinket's own stats are WL.TRINKET_FX .stats).
  function statsFor(id, it) {
    var f = fxOf(id);
    if (f && f.stats && f.equip && f.equip.zones && !WL.fxHolds(A.cfg, f.equip)) return f.stats;
    return it && it.stats;
  }
  // An item's stat line in the picker, with its zone bonus greyed out when the fight is not set there.
  function statHtml(id, it) {
    var f = fxOf(id), ks = zonesOf(id);
    if (!ks.length) return esc(statLine(it.stats));
    var q = f.equip;
    if (q && q.zones && f.stats) {
      var bonus = q.sp ? '+' + q.sp + ' SP' : q.spellPen ? '+' + q.spellPen + ' Spell Penetration' : q.mp5 ? '+' + q.mp5 + ' MP5' : 'Bonus';
      return esc(statLine(f.stats)) + ' · ' + zoneTag(id, bonus + ' in ' + ks.map(zoneName).join(' & '));
    }
    return esc(statLine(it.stats)) + ' · ' + zoneTag(id);
  }

  function slotHtml(s, right) {
    if (s === 'shirt' || s === 'tabard') return '<button type="button" class="v3slot' + right + '" disabled>' + iconHtml(null) + '<span class="v3st"><small>' + LABEL[s] + '</small><b>—</b></span></button>';
    var g = gearB(), main = itemOf(g.slots.mainHand);
    if (s === 'offHand' && main && main.slot === 'twoHand') return '<button type="button" class="v3slot' + right + '" disabled>' + iconHtml(null) + '<span class="v3st"><small>Off hand</small><b>Two-handed weapon</b></span></button>';
    var ee = (g.enchants || {})[s], it = itemOf(g.slots[s]), en = enchantOf(ee), zt = it ? zoneTag(g.slots[s].id) : '';
    // an enchant kept from before the two-hand check (a saved state, an old link) on a one-hander: say that it adds nothing
    var enT = en ? enchName(ee.id, en) + (WL.enchantFits(s, ee, it) ? '' : ' (two-handed weapons only: adds nothing)') : '';
    return '<button type="button" class="v3slot' + right + '" data-v3slot="' + s + '" aria-expanded="' + (picking === s) + '" title="' + esc(it ? it.name + ' — click to change' : 'Click to choose an item') + '">' +
      (it ? whItem(entryId(g.slots[s]), iconHtml(it)) : iconHtml(null)) + '<span class="v3st"><small>' + LABEL[s] + '</small><b class="' + (it ? QCLASS[it.quality] || '' : 'none') + '">' + (it ? whName(entryId(g.slots[s]), it) : 'Empty') + '</b>' +
      (en || zt ? '<em>' + esc(enT) + (en && zt ? ' · ' : '') + zt + '</em>' : '') + '</span></button>';
  }

  // The totals are for one race (app.js's Stats race, #t_race, which changes only that card, never a run): keep it on the
  // race this pane shows, so the table and the big DPS number are about the same character.
  function renderStats(race) {
    var tr = $('t_race');
    if (tr && race && race !== statsRace && tr.querySelector('option[value="' + race + '"]')) {
      statsRace = race;                                   // only when the pane's race changes: the build editor sets it too
      if (tr.value !== race) { tr.value = race; A.renderTotals(); return; }   // renderTotals re-renders this pane
    }
    var g = A.cfg.gear || {};
    $('v3dStatsFor').textContent = gearOnly ? 'Your gear alone.' : 'Gear, ' + ((WL.RACES[tr && tr.value] || {}).name || 'race') + ', buffs and consumables. Talents are added per build when it fights.';
    Array.prototype.forEach.call(document.querySelectorAll('#v3dStatsMode button'), function (bt) { bt.setAttribute('aria-pressed', String((bt.getAttribute('data-v3stats') === 'gear') === gearOnly)); });
    $('v3dStats').innerHTML = STATS.filter(function (x) { return !gearOnly || x[3]; }).map(function (x) {
      var v;
      if (gearOnly) { var n = +(x[3](g) || 0); v = x[2] ? n.toFixed(1).replace(/\.0$/, '') : fmt(n); }   // percentages to one decimal, as the Stats card
      else { var el = $('tv_' + x[0]); v = el ? el.textContent : '–'; }
      var added = gearOnly && x[4];
      return '<dt' + (added ? ' title="' + esc(x[4]) + '"' : '') + '>' + x[1] + '</dt><dd>' + (added ? '+' : '') + esc(v) + (x[2] && v !== '–' ? x[2] : '') + '</dd>';
    }).join('');
  }

  function render() {
    queued = false;
    var root = $('v3doll');
    if (!root || !A) return;
    var bl = builds();
    if (!buildKey || !bl.some(function (b) { return b.key === buildKey; })) buildKey = (A.results && A.results[0] && A.results[0].build.key) || bl[0].key;
    setHtml($('v3dL'), SLOTS_L.map(function (s) { return slotHtml(s, ''); }).join(''));
    setHtml($('v3dR'), SLOTS_R.map(function (s) { return slotHtml(s, ' r'); }).join(''));
    setHtml($('v3dW'), SLOTS_W.map(function (s) { return slotHtml(s, ''); }).join(''));
    // Rewritten only when the builds changed: render runs on every change, and new options close a list that is open
    // (and a click on the rail landing between two writes was lost). The value is set apart, so it needs no rewrite.
    var sel = $('v3dBuild'), opts = bl.map(function (b) { return '<option value="' + esc(b.key) + '">' + esc(b.short || b.name) + '</option>'; }).join('');
    if (sel._v3html !== opts) { sel._v3html = opts; sel.innerHTML = opts; }
    if (sel.value !== buildKey) sel.value = buildKey;
    var b = bl.filter(function (x) { return x.key === buildKey; })[0] || bl[0], e = estimate(buildKey), race = chosenRace();
    var raceName = e ? ((WL.RACES[e.row.race] || {}).name || e.row.race) : (race ? (WL.RACES[race] || {}).name : '');
    $('v3dRace').textContent = raceName || 'Your character';
    $('v3dSpec').textContent = (b.name || b.short) + (race || !e ? '' : ' · its best race');
    if (!e) {
      $('v3dDps').innerHTML = '—';
      $('v3dDelta').textContent = '';
      $('v3dHint').textContent = 'Press Sim! to see this build\'s DPS in your gear.';
    } else {
      // The big number is always the simmed one and changes only with a new Sim! (user: "when gear is changed, the main
      // sim number shouldn't immediately change … show a comparison (ie +/- the dps gain)"); a change since the run is
      // shown under it as an estimated gain. The estimate covers gear stats only: a buff, talent or fight change moves
      // nothing here, so it says so instead of showing +0.
      $('v3dDps').innerHTML = fmt(e.row.dps) + ' <small>DPS</small>';
      var d = e.dps - e.row.dps;
      // Short lines, the detail on hover (user: "too much text"); each line keeps one line's height (v3.css), so the
      // pane never changes size when the text does.
      var dl = $('v3dDelta');
      dl.innerHTML = e.exact ? '± ' + (e.row.dpsErr || 0).toFixed(1) + ' · ' + fmt(e.row.iterations || 0) + ' fights'
        : Math.abs(d) < 0.05 ? 'Changed'
        : '<span class="' + (d >= 0 ? 'up' : 'down') + '">' + (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '</span> est.';
      dl.title = e.exact ? 'Simmed: ± the 95% margin, over this many fights'
        : Math.abs(d) < 0.05 ? 'Your setup changed since this Sim! (buffs, talents or the fight): press Sim! for the new number'
        : 'Estimated change from your gear swap, ≈ ' + fmt(e.dps) + ' DPS, from the last Sim!\'s stat weights. Press Sim! for the exact number';
      $('v3dHint').textContent = e.exact ? 'Simmed' : 'Sim! to update';
    }
    var mode = A.cfg.gearMode && MODE[A.cfg.gearMode];
    $('v3dMode').textContent = mode ? 'Gear: ' + mode + ', each build in its own list (shown: ' + (b.short || b.name) + '\'s). Change any slot to make it your own gear.' : '';
    renderStats(e ? e.row.race : race);
    var fits = bl.map(function (x) { return [x, estimate(x.key)]; }).filter(function (p) { return p[1]; }).sort(function (p, q) { return q[1].dps - p[1].dps; });
    if (fits.length) {
      var hi = fits[0][1].dps, lo = fits[fits.length - 1][1].dps * 0.95;
      setHtml($('v3dFits'), fits.map(function (p) {
        return '<button type="button" class="v3fit" data-v3build="' + esc(p[0].key) + '" aria-current="' + (p[0].key === buildKey) + '"><span>' + esc(p[0].short || p[0].name) + '</span><b>' + fmt(p[1].dps) + '</b>' +
          '<i style="width:' + Math.max(2, (p[1].dps - lo) / ((hi - lo) || 1) * 100) + '%"></i></button>';
      }).join(''));
    } else setHtml($('v3dFits'), '<p class="v3muted">Press Sim! to compare the builds in your gear.</p>');
    $('v3dFitsFor').textContent = race ? 'as ' + (WL.RACES[race] || {}).name : 'each in its best race';
    renderPicker();
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(render); } }

  function renderPicker() {
    var box = $('v3pick');
    document.body.classList.toggle('v3picking', !!picking);
    box.classList.toggle('open', !!picking);
    if (!picking) return;
    var s = picking, g = gearB(), cur = itemOf(g.slots[s]), row = rowFor(buildKey);
    var w = weightsFor(buildKey) || { sp: 1 };
    var b = builds().filter(function (x) { return x.key === buildKey; })[0] || {};
    $('v3pTitle').textContent = LABEL[s] + ' · sorted for ' + (b.short || b.name || '');
    setHtml($('v3pCur'), (cur ? whItem(entryId(g.slots[s]), iconHtml(cur)) : iconHtml(null)) + '<span class="v3st"><small>Wearing</small><b class="' + (cur ? QCLASS[cur.quality] || '' : '') + '">' + (cur ? whName(entryId(g.slots[s]), cur) : 'Nothing') + '</b><small>' + esc(cur ? statLine(cur.stats) : '') + '</small></span>' +
      (cur ? '<button type="button" class="ghost sm" data-v3remove>Take off</button>' : ''));
    var types = typesOf(s), E = WL.ENCHANTS || {};
    var curEn = (g.enchants || {})[s];
    // the slot's enchants: from WL.ENCHANTS, so one added for a slot later (a belt one) shows up by itself; the Phase choice
    // filters them as it does items (WL.enchantPhase), the worn one always listed
    // An enchant made for two-handed weapons only is offered for the main hand only while it holds a two-hander (user: "I was
    // able to apply spellblasting to a 1h weapon"); without a weapon they all show, as putting one on sorts it out.
    var ench = Object.keys(E).filter(function (id) {
      var e = E[id];
      if (!(e.slots && e.slots.some(function (x) { return types.indexOf(x) >= 0 || x === s; }))) return false;   // no stats too (speed, resistances)
      if (!WL.enchantFits(s, +id, cur)) return false;
      return (curEn && +curEn.id === +id) || !(phase && WL.enchantPhase && WL.enchantPhase(id) > phase);
    });
    $('v3pEnchN').textContent = '(' + ench.length + ')';
    Array.prototype.forEach.call(box.querySelectorAll('[data-v3tab]'), function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-v3tab') === ptab)); t.setAttribute('aria-pressed', String(t.getAttribute('data-v3tab') === ptab)); });
    $('v3pFind').placeholder = ptab === 'ench' ? 'Enchant name or where it comes from' : 'Item name or where it drops';
    $('v3pHands').hidden = !(picking === 'mainHand' && ptab === 'items');   // weapons only
    if (ptab === 'ench') { renderEnchants(s, ench, curEn, w); return; }
    var q = $('v3pFind').value.trim().toLowerCase();
    var curVal = value(cur && statsFor(g.slots[s].id, cur), w);
    // A two-hander empties the off hand, so the off hand's value (its item and its enchant) counts against it.
    var offE = g.slots.offHand, offIt = itemOf(offE);
    var offVal = s === 'mainHand' && offIt ? value(statsFor(offE.id, offIt), w) + enchVal((g.enchants || {}).offHand, w) : 0;
    // Putting on a weapon also changes its enchant, as putOn does (WL.gearFixWeapon): a two-hander gets +65 Spell Power, a
    // one-hander loses a two-hand-only enchant and gets one back (oneHandEnchantFor). So a weapon is worth its stats plus
    // the enchant it will end up with, minus the enchant on now; else a staff would rank 65 spell power too low.
    var curEnVal = s === 'mainHand' && cur && WL.enchantFits('mainHand', curEn, cur) ? enchVal(curEn, w) : 0, ohBack;
    function weaponGain(it) {
      var ne = WL.weaponEnchantFor(it, curEn || null), ce = curEn && !curEn.custom ? E[curEn.id] : null;
      if (!ne && it.slot !== 'twoHand' && ce && ce.twoHand) {
        if (ohBack === undefined) ohBack = oneHandEnchantFor(it);   // the same for every one-hander: worked out once
        ne = ohBack && ohBack.entry;
      }
      return enchVal(ne, w) - curEnVal - (it.slot === 'twoHand' ? offVal : 0);
    }
    var list = Object.keys(WL.ITEMS).filter(function (id) {
      var it = WL.ITEMS[id];
      return types.indexOf(it.slot) >= 0 && (s !== 'mainHand' || handOk(it)) && !(phase && (it.phase || 1) > phase) && (!q || (it.name + ' ' + (it.from || '')).toLowerCase().indexOf(q) >= 0);
    }).map(function (id) { var it = WL.ITEMS[id]; return [id, it, value(statsFor(id, it), w) - curVal + (s === 'mainHand' ? weaponGain(it) : 0)]; })
      .sort(function (x, y) { return y[2] - x[2]; }).slice(0, 60);
    var worn = g.slots[s] && g.slots[s].id;
    setHtml($('v3pList'), list.map(function (x) {
      var on = +x[0] === +worn, gain = x[2];
      return '<a class="v3cand v3wh' + (on ? ' on' : '') + '" href="' + whHref('item=' + (+x[0])) + '" target="_blank" rel="noopener" role="button" data-v3item="' + x[0] + '">' + iconHtml(x[1]) +
        '<b class="' + (QCLASS[x[1].quality] || '') + '">' + esc(x[1].name) + '</b>' +
        '<span class="g ' + (on ? '' : gain > 0.05 ? 'up' : gain < -0.05 ? 'down' : '') + '">' + (on ? 'worn' : (gain > 0 ? '+' : '') + gain.toFixed(1) + '<small>DPS est.</small>') + '</span>' +
        '<small>' + statHtml(x[0], x[1]) + esc((x[1].from ? ' — ' + x[1].from : '') + ((x[1].phase || 1) > (WL.PHASE_NOW || 1) ? ' · ' + ((WL.PHASE_NAMES || {})[x[1].phase] || 'Phase ' + x[1].phase) : '')) + '</small></a>';
    }).join('') || '<p class="v3muted">' + (s === 'mainHand' && !hands.one && !hands.two ? 'Tick 1-hand or 2-hand to see weapons.' : 'No items match.') + '</p>');
  }

  // The Enchants tab: "No enchant" first, then the slot's enchants by DPS gain over the worn one. A slot with none says so.
  function renderEnchants(s, ench, curEn, w) {
    var E = WL.ENCHANTS || {}, q = $('v3pFind').value.trim().toLowerCase(), wornId = curEn ? +curEn.id : 0;
    var curV = value(wornId && E[wornId] ? E[wornId].stats : null, w);
    if (!ench.length) { setHtml($('v3pList'), '<p class="v3muted v3p-none">No enchants for this slot.</p>'); return; }
    var rows = ench.filter(function (id) { return !q || (enchName(id, E[id]) + ' ' + (E[id].from || '')).toLowerCase().indexOf(q) >= 0; })
      .map(function (id) { return [id, E[id], value(E[id].stats || {}, w) - curV]; })
      .sort(function (x, y) { return (!!x[1].noDps - !!y[1].noDps) || (y[2] - x[2]); });   // the ones with no DPS effect last
    setHtml($('v3pList'), '<button type="button" class="v3cand' + (wornId ? '' : ' on') + '" data-v3ench=""><span class="v3ic empty"></span><b>No enchant</b>' +
        '<span class="g">' + (wornId ? '' : 'on') + '</span><small>Nothing on the ' + esc(LABEL[s]) + ' slot</small></button>' +
      rows.map(function (x) {
        var on = +x[0] === wornId, gain = x[2], e = x[1], ph = WL.enchantPhase ? WL.enchantPhase(x[0]) : 1;
        var inner = iconHtml({ icon: e.icon, quality: 'uncommon' }) + '<b class="q2">' + esc(enchName(x[0], e)) + '</b>' +
          '<span class="g ' + (on || e.noDps ? '' : gain > 0.05 ? 'up' : gain < -0.05 ? 'down' : '') + '">' + (on ? 'on' : e.noDps ? '<small>no DPS effect</small>' : (gain > 0 ? '+' : '') + gain.toFixed(1) + '<small>DPS est.</small>') + '</span>' +
          '<small>' + esc((e.noDps ? (e.text || '') : statLine(e.stats || {})) + (e.from ? ' — ' + e.from : '') + (ph > (WL.PHASE_NOW || 1) ? ' · ' + ((WL.PHASE_NAMES || {})[ph] || 'Phase ' + ph) : '')) + '</small>';
        return e.wh ? '<a class="v3cand v3wh' + (on ? ' on' : '') + '" href="' + whHref(e.wh) + '" target="_blank" rel="noopener" role="button" data-v3ench="' + x[0] + '">' + inner + '</a>'
          : '<button type="button" class="v3cand' + (on ? ' on' : '') + '" data-v3ench="' + x[0] + '">' + inner + '</button>';
      }).join('') + (rows.length ? '' : '<p class="v3muted">No enchants match.</p>'));
  }

  // ---------- changes, all through app.js ----------
  function ensureOn() { if (!gearB().on) A.gbSwitch(true); }   // a slot change means you are giving your own gear
  // The one-hand weapon enchant you used last (user: "swapping back to a 1h should auto equip the last equipped or best
  // possible enchant"): kept when a two-hander replaces the one-hander (its +65 takes the slot) and when you pick one.
  var OH_KEY = 'wfs.v3ohEnchant';
  function keepOneHandEnchant(entry, weapon) {
    if (!entry || !weapon || weapon.slot === 'twoHand' || !WL.enchantFits('mainHand', entry, weapon)) return;
    try { localStorage.setItem(OH_KEY, JSON.stringify(entry)); } catch (e) { /* not kept */ }
  }
  // The enchant a one-hander gets back: the last one you used if it still fits, else the one worth the most DPS for the
  // build shown (the picker's own weights and Phase filter; enchants with no DPS effect never win).
  function oneHandEnchantFor(weapon) {
    var last = null;
    try { last = JSON.parse(localStorage.getItem(OH_KEY) || 'null'); } catch (e) { last = null; }
    if (last && (last.custom || (WL.ENCHANTS || {})[last.id]) && WL.enchantFits('mainHand', last, weapon)) return { entry: last, why: 'your last one' };
    var E = WL.ENCHANTS || {}, w = weightsFor(buildKey) || { sp: 1 }, types = typesOf('mainHand'), best = null, bv = 0;
    Object.keys(E).forEach(function (id) {
      var e = E[id];
      if (e.noDps || !(e.slots && e.slots.some(function (x) { return types.indexOf(x) >= 0 || x === 'mainHand'; }))) return;
      if (!WL.enchantFits('mainHand', +id, weapon) || (phase && WL.enchantPhase && WL.enchantPhase(id) > phase)) return;
      var v = value(e.stats || {}, w);
      if (v > bv) { bv = v; best = +id; }
    });
    return best ? { entry: { id: best }, why: 'the best for ' + ((builds().filter(function (x) { return x.key === buildKey; })[0] || {}).short || 'this build') } : null;
  }
  function putOn(s, id) {
    ensureOn();
    var it = WL.ITEMS[id], g = gearB();
    if (it && it.slot === 'twoHand') { delete g.slots.offHand; if (g.enchants) delete g.enchants.offHand; }
    var was = s === 'mainHand' && g.enchants && g.enchants.mainHand, wasEn = was && !was.custom ? (WL.ENCHANTS || {})[was.id] : null;
    if (s === 'mainHand') keepOneHandEnchant(was, itemOf(g.slots.mainHand));
    A.gbPutOn(s, id);
    // app.js (WL.gearFixWeapon) takes a two-hand-only enchant off a one-hander; its note goes to the old builder's message
    // line, which this page does not show, so the toast says it — and the one-hander gets an enchant back.
    var now = (gearB().enchants || {}).mainHand;
    if (wasEn && wasEn.twoHand && !now) {
      var back = it && it.slot !== 'twoHand' ? oneHandEnchantFor(it) : null, off = enchName(was.id, wasEn) + ' is for two-handed weapons only';
      if (back) {
        var g2 = gearB(), ben = back.entry.custom ? null : (WL.ENCHANTS || {})[back.entry.id];
        g2.enchants = g2.enchants || {};
        g2.enchants.mainHand = JSON.parse(JSON.stringify(back.entry));
        var nm = ben ? enchName(back.entry.id, ben) : 'Your own enchant';
        A.gbChanged(nm + ' is on the ' + (it ? it.name : 'main hand') + '.');
        if (N.toast) N.toast(off + ': ' + nm + ' (' + back.why + ') is on the ' + (it ? it.name : 'weapon') + ' instead.', 4000);
      } else if (N.toast) N.toast(off + ': taken off the ' + (it ? it.name : 'weapon') + '.');
    }
  }
  function setEnchant(s, id) {
    ensureOn();
    var g = gearB();
    if (!g.enchants) g.enchants = {};
    if (id) g.enchants[s] = { id: +id }; else delete g.enchants[s];
    if (s === 'mainHand' && id) keepOneHandEnchant(g.enchants[s], itemOf(g.slots.mainHand));
    var en = id ? (WL.ENCHANTS || {})[id] : null;
    A.gbChanged(en ? enchName(id, en) + ' is on the ' + LABEL[s] + ' slot.' : 'No enchant on the ' + LABEL[s] + ' slot.');
  }
  function takeOff(s) {
    ensureOn();
    var g = gearB(), it = itemOf(g.slots[s]);
    delete g.slots[s];
    if (g.enchants) delete g.enchants[s];
    A.gbChanged((it ? it.name : 'The item') + ' is off.');
  }
  function setBuild(k) {
    buildKey = k;
    // 2026-12-26 (user: the Sim bar "isn't reflecting that i sim wrack ds"): the build you choose here is also the row
    // selected in the Results table, as a click on it there would make it, so the Sim bar's stat chips show its stats
    var r = A.results && A.results.length ? A.mainRow(k) : null;
    if (r && N.select && N.sel !== A.id(r)) N.select(A.id(r));
    // In a gear mode the builder shows the list of the build under "Value for": keep it on the build you look at.
    var vf = $('gbValFor');
    if (vf && Array.prototype.some.call(vf.options, function (o) { return o.value === k; }) && vf.value !== k) {
      vf.value = k; vf.dispatchEvent(new Event('change', { bubbles: true }));
    }
    queue();
  }

  function build() {
    var pane = $('pane_gear'), top = $('gearTop');
    if (!pane || !top || $('v3doll')) return;
    var root = document.createElement('section');
    root.id = 'v3doll'; root.className = 'v3doll'; root.setAttribute('aria-label', 'Your character');
    root.innerHTML =
      '<div class="v3d-bar" id="v3dBar"></div>' +
      '<div class="v3d-main"><div class="v3d-doll">' +
        '<div class="v3d-center">' +
          '<div class="v3d-who" id="v3dWho"><label class="v3d-f">Build<select id="v3dBuild"></select></label></div>' +
          '<div class="v3d-stage"><div class="v3d-race" id="v3dRace"></div><div class="v3d-spec" id="v3dSpec"></div>' +
            '<div class="v3d-dps" id="v3dDps"></div><div class="v3d-delta" id="v3dDelta"></div><div class="v3d-hint" id="v3dHint"></div>' +
            '<div class="v3d-mode" id="v3dMode"></div></div>' +
          '<div class="v3d-stats"><div class="v3d-sh"><h3>Stats</h3><span class="v3seg" id="v3dStatsMode" role="group" aria-label="Which stats">' +
            '<button type="button" data-v3stats="all" aria-pressed="true">Everything</button><button type="button" data-v3stats="gear" aria-pressed="false">Gear only</button></span></div>' +
            '<p class="v3muted" id="v3dStatsFor"></p><dl id="v3dStats"></dl></div>' +
          '<div class="v3d-rail"><h3>Your gear in every build</h3><p class="v3muted">DPS of each build in this gear, <span id="v3dFitsFor"></span>. Pick one to look at it.</p><div id="v3dFits"></div></div>' +
        '</div>' +
        '<div class="v3d-col" id="v3dL"></div>' +
        '<div class="v3d-col r" id="v3dR"></div>' +
        '<div class="v3d-weap" id="v3dW"></div>' +
      '</div>' +
      '</div>' +
      '<details class="v3d-more" id="v3dMore"><summary>More gear tools: gear modes, gear codes, the armory, the optimizer, trinket timing</summary></details>';
    pane.insertBefore(root, top);
    $('v3dMore').appendChild(top);                     // M's whole gear card, ids and listeners intact
    var sets = document.querySelector('#gear .gbsets');
    if (sets) $('v3dBar').appendChild(sets);           // the gear set bar (v3.js) leads the pane
    var race = document.querySelector('label[for="myRace"]');
    if (race) $('v3dWho').insertBefore(race, $('v3dWho').firstChild);
    var pick = document.createElement('aside');
    pick.id = 'v3pick'; pick.className = 'v3pick'; pick.setAttribute('aria-label', 'Choose an item');
    pick.innerHTML = '<div class="v3p-h"><div class="v3p-row"><h2 id="v3pTitle"></h2><button type="button" class="v3p-x" data-v3close aria-label="Close">✕</button></div>' +
      '<div class="v3p-cur" id="v3pCur"></div><div class="v3p-tools"><label class="v3d-f v3p-find">Search<input id="v3pFind" placeholder="Item name or where it drops"></label>' +
      '<label class="v3d-f">Phase<select id="v3pPhase">' + (WL.PHASE_CHOICES || []).map(function (c) { return '<option value="' + c.v + '"' + (c.v === phase ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<fieldset class="v3p-hands" id="v3pHands" hidden><legend class="v3sr">Weapon type</legend>' +
      '<label><input type="checkbox" data-v3hand="one"' + (hands.one ? ' checked' : '') + '> 1-hand</label>' +
      '<label><input type="checkbox" data-v3hand="two"' + (hands.two ? ' checked' : '') + '> 2-hand</label></fieldset>' +
'</div><div class="v3seg v3p-tabs" role="tablist"><button type="button" role="tab" data-v3tab="items">Items</button><button type="button" role="tab" data-v3tab="ench">Enchants <span id="v3pEnchN"></span></button></div></div><div class="v3p-list" id="v3pList"></div>' +
      '<p class="v3p-foot">Sorted by DPS from this build\'s stat weights: a quick guide (set bonuses and the hit cap are not in it). Sim! gives the exact numbers.</p>';
    document.body.appendChild(pick);

    // a zone tag (in a slot or a picker row) switches its zones, and does nothing else
    document.addEventListener('click', function (e) {
      var z = e.target.closest && e.target.closest('.v3zone[data-v3zones]');
      if (!z) return;
      e.preventDefault();
      e.stopPropagation();
      toggleZones(z.getAttribute('data-v3zones').split(','), !z.classList.contains('on'));
    }, true);
    root.addEventListener('click', function (e) {
      if (whClick(e)) return;
      var m = e.target.closest('[data-v3stats]');
      if (m) {
        gearOnly = m.getAttribute('data-v3stats') === 'gear';
        try { localStorage.setItem('wfs.v3statsGear', gearOnly ? '1' : '0'); } catch (x) { /* storage blocked: this visit only */ }
        queue(); return;
      }
      var t = e.target.closest('[data-v3slot],[data-v3build]');
      if (!t) return;
      if (t.hasAttribute('data-v3slot')) { var s = t.getAttribute('data-v3slot'); picking = picking === s ? null : s; ptab = 'items'; $('v3pFind').value = ''; queue(); }
      else setBuild(t.getAttribute('data-v3build'));
    });
    $('v3dBuild').addEventListener('change', function (e) { setBuild(e.target.value); });
    pick.addEventListener('click', function (e) {
      if (whClick(e)) return;
      var tab = e.target.closest('[data-v3tab]');
      if (tab) { ptab = tab.getAttribute('data-v3tab'); $('v3pFind').value = ''; renderPicker(); return; }
      var en = e.target.closest('[data-v3ench]');
      if (en) { setEnchant(picking, en.getAttribute('data-v3ench')); queue(); return; }
      var t = e.target.closest('[data-v3item],[data-v3close],[data-v3remove]');
      if (!t) return;
      if (t.hasAttribute('data-v3close')) picking = null;
      else if (t.hasAttribute('data-v3remove')) takeOff(picking);
      else putOn(picking, +t.getAttribute('data-v3item'));
      queue();
    });
    $('v3pFind').addEventListener('input', renderPicker);
    $('v3pHands').addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-v3hand');
      if (!k) return;
      hands[k] = e.target.checked;
      try { localStorage.setItem('wfs.v3hands', JSON.stringify(hands)); } catch (x) { /* storage blocked: this visit only */ }
      renderPicker();
    });
    $('v3pPhase').addEventListener('change', function (e) {
      phase = +e.target.value;
      try { localStorage.setItem('wfs.v3phase', String(phase)); } catch (x) { /* storage blocked: this visit only */ }
      renderPicker();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && picking) { picking = null; queue(); } });
    var mr = $('myRace');
    if (mr) mr.addEventListener('change', queue);
    // the picker belongs to the Character view: leaving it closes the drawer
    document.addEventListener('click', function (e) { if (e.target.closest('#v3views [data-v3]') && picking) { picking = null; queue(); } });
  }

  // Wowhead places its tooltip by the mouse; over a picker row it goes to the left of the row's icon instead, its top right
  // corner at the icon's top left (user). Each tooltip box is watched (style / data-visible) and moved after Wowhead
  // moves it; only when off by more than a pixel, so the watcher does not wake itself.
  var tipRow = null, tipWatch = window.MutationObserver ? new MutationObserver(placeTip) : null;
  function placeTip() {
    if (!tipRow || !document.body.contains(tipRow)) return;
    var t = document.querySelector('.wowhead-tooltip[data-visible="yes"]'), ic = tipRow.querySelector('.v3ic');
    if (!t || !ic || !t.offsetWidth) return;
    var r = ic.getBoundingClientRect(), fixed = getComputedStyle(t).position === 'fixed';
    var L = Math.max(4, r.left - t.offsetWidth - 6) + (fixed ? 0 : window.scrollX);
    var T = Math.max(4, Math.min(r.top, window.innerHeight - t.offsetHeight - 4)) + (fixed ? 0 : window.scrollY);
    if (Math.abs((parseFloat(t.style.left) || 0) - L) > 1) t.style.left = L + 'px';
    if (Math.abs((parseFloat(t.style.top) || 0) - T) > 1) t.style.top = T + 'px';
  }
  function watchTips() {
    if (!tipWatch) return;
    Array.prototype.forEach.call(document.querySelectorAll('.wowhead-tooltip'), function (t) {
      if (t._v3w) return;
      t._v3w = true;
      tipWatch.observe(t, { attributes: true, attributeFilter: ['style', 'data-visible'] });
    });
  }

  function fitPanel() {
    var cb = $('cbody'), c = document.querySelector('#v3doll .v3d-center');
    if (!cb || !c || !cb.clientHeight) return;
    var top = c.getBoundingClientRect().top - cb.getBoundingClientRect().top + cb.scrollTop;   // where the panel starts inside #cbody
    // #cbody's bottom padding is the page baseline (v3.css --v3end): the panel's own end keeps that room too, so its last
    // box is not cut off at the view's edge
    var end = parseFloat(getComputedStyle(cb).paddingBottom) || 8;
    $('v3doll').style.setProperty('--v3panelH', Math.max(240, Math.round(cb.clientHeight - Math.min(top, 90) - end)) + 'px');
  }

  // ---------- the tour (user: "the tour needs to be updated"): v3's own steps. app/new/charts.js hands these to app.js on
  // v3.html (it would give layout M's); a fourth field is the view the step is in, which charts.js's tourShow opens first
  // (core allows one override per name, and that one is charts.js's). ----------
  WL.V3_TOUR = [
    [null, 'Welcome to Xn\'s Warlock Sim - Fork by Bock', 'A short look around. Move with the buttons or the arrow keys, and skip it any time: "Tour" at the top starts it again.'],
    ['#v3views', 'Three views', 'Character: your gear. Buffs & Fight: buffs, consumables and the fight. Results: every build ranked, with its analytics. On a phone they sit at the bottom.', 'char'],
    ['#v3dBar', 'Gear sets', 'Save what you wear under a name of your own and put it back on in one click, also after closing the browser. The Phase 1 BiS lists are here too.', 'char'],
    ['#v3dL', 'Your gear', 'Click a slot to change it. The picker lists the items by how much DPS they add for your build, with a Phase filter, and the slot\'s enchants on their own tab. Hover an item for its Wowhead tooltip.', 'char'],
    ['#v3doll .v3d-center', 'Your character', 'Your race and build, the build\'s DPS from the last Sim! (after a gear change, the estimated gain shows under it until you press Sim!), your stats with buffs or gear only, and every build in your gear. It scrolls on its own.', 'char'],
    ['#simBar', 'Sim!', 'Simulates every build with your settings. While it runs you see how far it is; afterwards the bar says whether the results still match your settings.', 'char'],
    ['#char', 'Buffs & Fight', 'Buffs, consumables and the fight: its length, the boss, and the zone that biome gear depends on (Fight & pets). Presets load a whole setup and leave your gear as it is.', 'raid'],
    ['#buildPanel', 'Results', 'Every build with every race, simulated over many fights. Click a row: its numbers show in the analytics beside it: damage by spell, the fights, stat weights, upgrades.', 'res'],
  ];

  // The numbers behind the pane, for tests/test-v3-review.js: the weights and estimates are easy to get subtly wrong
  // (school shares, gear-mode lists) and the drawn text rounds them.
  WL.V3CHAR = { weightsFor: weightsFor, estimate: estimate };

  N.module('v3char', {
    ready: function (api) {
      A = api;
      build();
      ['render', 'renderGear', 'renderTotals', 'renderSimStatus'].forEach(function (n) { N.on('after:' + n, queue); });
      render();
      fitPanel();
      document.addEventListener('mouseover', function (e) { tipRow = e.target.closest ? e.target.closest('#v3pick .v3cand') : null; if (tipRow) { watchTips(); placeTip(); } }, true);
      if (window.MutationObserver) new MutationObserver(watchTips).observe(document.body, { childList: true });   // Wowhead adds its boxes to body
      // the zone changes what biome gear shows and is worth
      document.addEventListener('change', function (e) { if (e.target && e.target.id === 'zone') queue(); });
      N.on('after:initSettings', queue);
      var cb = $('cbody');
      if (cb && window.ResizeObserver) new ResizeObserver(fitPanel).observe(cb);
    },
  });
})();
