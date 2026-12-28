// app/v3/v3.js: the v3 page (v3.html, 2026-12-21; mockup: mockups/ux-v3.html). Layout M underneath, unchanged: the same
// partials, ids, area modules and app/app.js. This module only decides which of M's regions a view shows, so every feature
// keeps working and index.html stays the fallback:
//   Character     the gear builder (#pane_gear) as the whole page, laid out like the in-game character pane, with the
//                 race box (#myRace, moved here from the Sim bar: you pick your race, the sim does not hunt for one)
//   Raid & fight  the column's settings (#settings: stats, buffs, consumables, fight) and its other views
//   Results       the ranking (#buildPanel) and the analytics of the selected row (#dock)
// Views are CSS (body[data-v3view], app/v3/v3.css) plus a click on M's own tabs where M keeps state (#tab_gear, #cviews),
// so column.js stays the only owner of that state. The open view is kept in this browser ('wfs.v3view').
(function () {
  'use strict';
  if (!(window.WL && WL.NEWUI)) return;
  var N = WL.NEWUI, KEY = 'wfs.v3view', SET_KEY = 'wfs.v3gbSet';
  // Gear sets and presets are split on this page (user, 2026-12-21): a preset never changes your gear (app.js loadPreset).
  // Set at load, long before anyone can open the Presets menu.
  WL.PRESET_KEEPS_GEAR = true;
  // 'raid' keeps its key (stored views, the tour, CSS); its name says what is in it (user: "should be renamed to something more clear")
  var VIEWS = [['char', 'Character'], ['raid', 'Buffs & Fight'], ['res', 'Results']];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var view = 'char';
  function $(id) { return document.getElementById(id); }
  function selected(el) { return !!el && el.getAttribute('aria-selected') === 'true'; }

  function remembered() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) { v = null; }   // storage blocked (private mode, artifact): start on Character
    return VIEWS.some(function (x) { return x[0] === v; }) ? v : 'char';
  }

  // Shows view v. sync=false only sets the CSS state (init: M's tabs have no listeners yet, clicking them would do nothing).
  function show(v, sync) {
    view = v;
    document.body.setAttribute('data-v3view', v);
    Array.prototype.forEach.call(document.querySelectorAll('#v3views button'), function (b) {
      var on = b.getAttribute('data-v3') === v;
      b.setAttribute('aria-current', on ? 'page' : 'false');   // app/new/charts.js's tour reads it
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    try { localStorage.setItem(KEY, v); } catch (e) { /* not kept: the page still works */ }
    if (sync === false) return;
    var charTab = document.querySelector('#cviews [data-view="char"]'), gearTab = $('tab_gear'), buffsTab = $('tab_buffs');
    // Character needs the column's own "Character & fight" view with its Gear tab open; Raid & fight must not leave the
    // Gear tab open (in v3 the gear has its own view, so the settings tabs start at Buffs).
    if (v === 'char') {
      if (charTab && !selected(charTab)) charTab.click();
      if (gearTab && !selected(gearTab)) gearTab.click();
    } else if (v === 'raid' && gearTab && selected(gearTab) && buffsTab) buffsTab.click();
    window.scrollTo(0, 0);
  }

  // Whatever opens a part of the page (core's reveal: a step key, "Edit a copy", "load a build code", a proxy button)
  // first shows the v3 view that holds it: the column's editor and settings live in Buffs & Fight, the gear in Character,
  // the ranking and analytics in Results. Without this they opened out of sight in another view.
  function viewFor(t) {
    if (!t || !t.closest) return null;
    if (t.closest('#buildPanel, #dock, .topcard')) return 'res';
    if (t.closest('#pane_gear, #v3doll, #v3pick, #tab_gear')) return 'char';   // #tab_gear: the 5 key (core's step 5)
    if (t.closest('#char')) return 'raid';
    return null;
  }
  (function () {
    var reveal = N.reveal;
    if (typeof reveal !== 'function') return;
    N.reveal = function (target) {
      var t = typeof target === 'string' ? document.getElementById(target) || document.querySelector(target) : target;
      var v = viewFor(t && t.nodeType === 1 ? t : null);
      if (v && v !== view && document.body.classList.contains('v3')) show(v);
      return reveal.apply(N, arguments);
    };
  })();

  // The header (user: the "Tour" links "should swap places with the Character / raid / results tabs. Then we can also make
  // them real tabs"): the link row moves up beside the title, and the views are a tab row under it (role tablist, arrow
  // keys), with the Import menu at its right end.
  function buildNav() {
    var header = document.querySelector('.app > header'), row = header && header.querySelector('.hrow');
    if (!row || $('v3views')) return;
    var links = header.querySelector('.toplinks'), h1 = row.querySelector('h1');
    if (links) row.insertBefore(links, h1 ? h1.nextSibling : row.firstChild);
    var bar = document.createElement('div');
    bar.className = 'v3tabbar';
    bar.innerHTML = '<div id="v3views" class="v3views" role="tablist" aria-label="Views">' + VIEWS.map(function (x) {
      return '<button type="button" role="tab" id="v3tab_' + x[0] + '" data-v3="' + x[0] + '" aria-controls="work" aria-selected="false" aria-current="false" tabindex="-1">' + x[1] + '</button>';
    }).join('') + '</div>' + importHtml();
    header.appendChild(bar);
    var nav = $('v3views');
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v3]');
      if (b) show(b.getAttribute('data-v3'));
    });
    nav.addEventListener('keydown', function (e) {                   // a tab row: Left / Right / Home / End move and open
      var tabs = Array.prototype.slice.call(nav.querySelectorAll('[role="tab"]')), i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      var j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
      if (j < 0) return;
      e.preventDefault();
      tabs[j].focus();
      show(tabs[j].getAttribute('data-v3'));
    });
    wireImport();
  }

  // ---------- Import (the mockup's button): every way in, in one menu ----------
  var IMPORTS = [
    ['armory', 'From the armory', 'Your gear, enchants, talents and race from your character\'s armory page'],
    ['gear', 'Gear code or addon export', 'A WFG1 code from the in-game addon, a gear code from this sim, or an armory link'],
    ['settings', 'Settings code', 'A whole setup someone shared: buffs, consumables, fight, gear'],
  ];
  function importHtml() {
    // the usual import mark: an arrow down into a tray
    return '<div class="v3imp"><button type="button" id="v3import" class="v3impbtn" aria-haspopup="true" aria-expanded="false" aria-controls="v3importMenu">' +
      '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.75v8.5M4.5 7 8 10.5 11.5 7M2.25 10.5v3.75h11.5V10.5"/></svg> Import</button>' +
      '<div class="v3menu" id="v3importMenu" role="menu" hidden>' + IMPORTS.map(function (x) {
        return '<button type="button" role="menuitem" data-v3imp="' + x[0] + '"><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></button>';
      }).join('') + '</div></div>';
  }
  function wireImport() {
    var btn = $('v3import'), menu = $('v3importMenu');
    if (!btn || !menu) return;
    function open(on) { menu.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) { var f = menu.querySelector('button'); if (f) f.focus(); } }
    btn.addEventListener('click', function () { open(menu.hidden); });
    document.addEventListener('click', function (e) { if (!menu.hidden && !e.target.closest('.v3imp')) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { open(false); btn.focus(); } });
    menu.addEventListener('click', function (e) {
      var it = e.target.closest('[data-v3imp]');
      if (!it) return;
      open(false);
      importFrom(it.getAttribute('data-v3imp'));
    });
  }
  // Each one opens what app.js already has for it: the armory dialog, the gear card's code box, Codes & batch.
  function importFrom(k) {
    if (k === 'armory') { var a = document.querySelector('button[data-armopen]'); if (a) a.click(); return; }
    if (k === 'gear') {
      show('char');
      var more = $('v3dMore'), code = $('gbCode');
      if (more) more.open = true;
      if (code) setTimeout(function () { code.scrollIntoView({ block: 'center' }); code.focus(); }, 50);
      return;
    }
    show('raid');
    var io = document.querySelector('#cviews [data-view="io"]');
    if (io) io.click();
    setTimeout(function () {
      var f = Array.prototype.filter.call(document.querySelectorAll('#char textarea, #char input[type="text"]'), function (x) { return x.getClientRects().length && !x.closest('#pane_gear'); })[0];
      if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); }
    }, 80);
  }

  // ---------- Buffs & fight: long help notes fold into an (i) button (user: "a lot of text that feels cluttered") ----------
  // The note stays where app.js keeps it (and keeps updating it); it is only hidden until its button is pressed.
  var INFO_SEL = '#char p.meta, #char .critwhy, #char p.hx';
  // One (i) per run of notes (user: two side by side under the stats "is confusing"), and never an (i) inside a note that
  // is itself behind one (user: "a (i) should not have another (i) within it").
  function infoButton(el) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'v3info';
    b.textContent = 'i';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', 'More about this');
    b._v3notes = [];
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-expanded') !== 'true';
      b._v3notes.forEach(function (n) { n.classList.toggle('v3open', on); });
      b.setAttribute('aria-expanded', String(on));
    });
    el.parentNode.insertBefore(b, el);
    return b;
  }
  function addNote(b, el) {
    // help.js may have folded it behind its own "ⓘ more" first: that was a second (i) inside this one (user: "there's a
    // nested info button"). Its nodes go back in place; help.js skips .v3infotext from now on.
    var more = el.querySelector(':scope > .hx-more'), tog = el.querySelector(':scope > .hx-tog');
    if (more) { while (more.firstChild) el.insertBefore(more.firstChild, more); more.remove(); }
    if (tog) tog.remove();
    if (more || tog) el.classList.remove('hx', 'hx-cut', 'hx-open');
    el.setAttribute('data-v3info', '');
    el.classList.add('v3infotext');
    b._v3notes.push(el);
    b.title = b._v3notes.map(function (n) { return n.textContent.trim(); }).join('\n\n').slice(0, 500);
  }
  // ---------- Results: the ranking's actions in one Share menu, its notes behind an (i) (user: "not cluttered") ----------
  // The buttons are moved, not copied, so app.js's and header.js's handlers (bound to them by id) keep working.
  function shareMenu() {
    var tools = document.querySelector('.topcard .tools');
    if (!tools || document.getElementById('v3share')) return;
    var wrap = document.createElement('span');
    wrap.className = 'v3sharew';
    wrap.innerHTML = '<button type="button" id="v3share" class="ghost sm v3sharebtn" aria-haspopup="true" aria-expanded="false" aria-controls="v3shareMenu">' +
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M8 10V1.75M4.75 5 8 1.75 11.25 5M2.75 8.5v5.75h10.5V8.5"/></svg> Share ▾</button>' +
      '<div class="v3sharemenu" id="v3shareMenu" role="menu" hidden></div>';
    tools.insertBefore(wrap, tools.firstChild);
    var menu = wrap.querySelector('#v3shareMenu'), btn = wrap.querySelector('#v3share');
    ['refBar', 'shareBtn', 'copyResBtn', 'nIoBtn', 'nKeysBtn'].forEach(function (id) { var el = $(id); if (el) menu.appendChild(el); });
    var open = function (on) { menu.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(menu.hidden); });
    // a pick closes the menu after its own handler ran (Keys and Codes & batch open their own panel)
    menu.addEventListener('click', function (e) { if (e.target.closest('button')) setTimeout(function () { open(false); }, 0); });
    document.addEventListener('click', function (e) { if (!menu.hidden && !wrap.contains(e.target)) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { open(false); btn.focus(); } });
  }
  // The box "Share this build" and Copy results open (#shareOut, app.js fills it) had a plain "Close" word under its
  // message (user: "the close button is not obvious or in an intuitive location"). It gets the popovers' head instead (a
  // title and the ✕ at its top right, as Keyboard and "since" have), and Esc or a click outside closes it, as they do.
  // The ✕ is app.js's own #shareClose, moved, so its handler keeps working.
  function shareBox() {
    var box = $('shareOut'), x = $('shareClose');
    if (!box || !x || box.querySelector('.v3shph')) return;
    var head = document.createElement('div');
    head.className = 'ph v3shph';
    head.innerHTML = '<b>Share</b>';
    x.className = 'ghost xs x';
    x.textContent = '✕';
    x.setAttribute('aria-label', 'Close');
    x.title = 'Close (Esc)';
    head.appendChild(x);
    box.insertBefore(head, box.firstChild);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Share');
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) box.hidden = true; });
    // pointerdown, not click: the click that opens the box (Share this build) comes after it, so it is never closed at once
    document.addEventListener('pointerdown', function (e) { if (!box.hidden && !box.contains(e.target)) box.hidden = true; });
  }
  function rankNotes() {
    var tn = document.querySelector('#buildPanel .tnote');
    if (!tn || tn.querySelector(':scope > .v3info')) return;
    // the table's "+ New build … load a build code" row, on this line instead (one row less under the ranks; the row is
    // hidden by v3.css). Same buttons: core's data-proxy clicks the editor's New, ranking.js's data-rk opens the code box.
    var acts = document.createElement('span');
    acts.className = 'v3rkacts';
    acts.innerHTML = '<button type="button" class="xs" data-proxy="edNew" data-proxy-reveal title="Start an empty build in the build editor">+ New build</button>' +
      '<button type="button" class="link" data-rk="code" title="A build code (WFB1:…) or a Wowhead talent link, in the build editor">load a build code</button>';
    tn.insertBefore(acts, tn.firstChild);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'v3info'; b.textContent = 'i';
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'About this table: how to use it and where the numbers come from');
    b.title = 'How to use the table, and where the numbers come from';
    b.addEventListener('click', function () { var on = !tn.classList.contains('v3open'); tn.classList.toggle('v3open', on); b.setAttribute('aria-expanded', String(on)); });
    tn.insertBefore(b, tn.firstChild);
  }

  // ---------- Results: the ranking's spells as one bar, the Damage tab's uptimes as a column, the sticky tab row ----------
  // Each row's spell chips become segments of one full-width bar, each as wide as its share of the damage (user: the
  // space to the right of the ranks). The share is the chip's own % (ranking.js caches the cell's HTML, so the width is
  // set on the live chips after each render).
  function rankBars() {
    Array.prototype.forEach.call(document.querySelectorAll('#results .pdrow:not([data-v3w])'), function (row) {
      row.setAttribute('data-v3w', '');
      // the build's own spells sit in a wrapper (.pdown): it grows by their sum, they by their own share inside it
      var grow = function (pd) { var p = pd.querySelector('.pct'), v = p ? parseFloat(p.textContent) : 0; return Math.max(isFinite(v) ? v : 0, 0.5); };
      Array.prototype.forEach.call(row.querySelectorAll('.pd'), function (pd) { pd.style.flexGrow = String(grow(pd)); });
      Array.prototype.forEach.call(row.querySelectorAll(':scope > .pdown'), function (w) {
        var sum = 0;
        Array.prototype.forEach.call(w.querySelectorAll(':scope > .pd'), function (pd) { sum += grow(pd); });
        w.style.flexGrow = String(sum || 1);
      });
    });
  }
  // The Damage tab: an Uptime column in the Spells table, with its bar (user: "make uptime a column on the spells table",
  // then "combine other uptimes so we don't have the uptime table at all, and restore the uptime bars"). A spell's row
  // takes its uptime by name ("Weakness Analyzer (on-use trinket)" = "Weakness Analyzer"); the uptimes with no spell row
  // (talent and racial buffs, a potion) become rows of their own at the end, under a divider. The Uptimes box goes; its
  // other lines (dazes and stuns per fight) move under the table.
  function plainName(t) { return String(t || '').replace(/\(.*?\)/g, '').replace(/[▸›]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function upCell(td, pct) {
    var v = parseFloat(pct);
    td.className = 'n v3up';
    td.innerHTML = '<span class="v3upw"><span class="v3ubar" aria-hidden="true"><span style="width:' + Math.max(0, Math.min(100, isFinite(v) ? v : 0)).toFixed(1) + '%"></span></span>' +
      '<span class="v3upn">' + esc(pct) + '</span></span>';
  }
  // A spell from an item (Prism of Duality, Soulrip Staff, Weakness Analyzer) is listed by app.js without an icon: the
  // item's own icon goes in, from the gear builder's icon sheet (data/item-db.js WL.ITEM_ICONS), sized as the table's.
  var itemByName = null;
  function itemIcon(name, size) {
    var I = WL.ITEM_ICONS, IT = WL.ITEMS;
    if (!I || !IT) return '';
    if (!itemByName) {
      itemByName = {};
      Object.keys(IT).forEach(function (id) { var it = IT[id]; if (it && it.name && it.icon != null) itemByName[it.name.toLowerCase()] = it; });
    }
    var it = itemByName[String(name || '').trim().toLowerCase()];
    if (!it) return '';
    var px = size || 16, x = (it.icon % I.cols) * px, y = Math.floor(it.icon / I.cols) * px;
    return '<span class="v3itico" data-v3name="' + esc(it.name) + '" aria-hidden="true" style="width:' + px + 'px;height:' + px + 'px;background-image:url(' + I.file +
      ');background-size:' + (I.cols * px) + 'px auto;background-position:-' + x + 'px -' + y + 'px"></span>';
  }
  function itemIcons() {
    Array.prototype.forEach.call(document.querySelectorAll('#dockbody table tbody tr > td:first-child, #dockbody .tl-labels > div'), function (td) {
      if (td.hasAttribute('data-v3ic') || td.querySelector('img, .ico, .v3itico, .ico2')) return;
      td.setAttribute('data-v3ic', '');
      var lab = td.parentNode.classList.contains('tl-labels');
      // the timeline names an item "Weakness Analyzer (on-use trinket)": the item is the part before the brackets
      var h = itemIcon(td.textContent.replace(/[▸›]/g, '').replace(/\s*\(.*$/, ''), lab ? 14 : 16);
      if (h) td.insertAdjacentHTML('afterbegin', h);
    });
    // the timeline's names: cut with "…" (v3.css), the whole name on hover (user: "truncate with ... and a tooltip")
    Array.prototype.forEach.call(document.querySelectorAll('#dockbody .tl-labels > div:not([title])'), function (d) {
      d.title = d.textContent.trim();
    });
  }

  // ---------- Wowhead tooltips on the spells (user: "Ideally all spells have wowhead tooltips") ----------
  // Wowhead's script shows a tooltip only on a link to its page, so each spell icon in the ranking and the analytics goes
  // inside one: a spell (data/spells.js ids), a talent (data/talents.js wid), a racial, a consumable or an item. A plain
  // click still does what it did (a chip picks its spell, a row opens its maths); Ctrl / Shift / the middle button open
  // Wowhead. An icon with the sim's own tooltip (data-tip) keeps it: two tooltips at once would cover each other.
  var whRefs = null;
  function whRefOf(name) {
    if (!whRefs) {
      whRefs = {};
      var put = function (n, ref) { var k = String(n || '').trim().toLowerCase(); if (k && !whRefs[k]) whRefs[k] = ref; };
      Object.keys(WL.SPELLS || {}).forEach(function (k) { var x = WL.SPELLS[k]; if (x && x.id) put(x.name, 'spell=' + x.id); });
      (Array.isArray(WL.TALENTS) ? WL.TALENTS : Object.keys(WL.TALENTS || {}).map(function (k) { return WL.TALENTS[k]; })).forEach(function (t) { if (t && t.wid) put(t.name, 'spell=' + t.wid); });
      Object.keys(WL.RACES || {}).forEach(function (r) { (WL.RACES[r].racials || []).forEach(function (y) { if (y.id) put(y.name, 'spell=' + y.id); }); });
      // Raid buffs and boss debuffs (the value chart's rows): their own spell, e.g. Moonkin Aura 24907, not Moonkin Form
      var D = WL.DEFAULT_CONFIG || {};
      ['buffs', 'debuffs'].forEach(function (g) { Object.keys(D[g] || {}).forEach(function (k) { var x = D[g][k]; if (x && x.id) put(x.name, 'spell=' + x.id); }); });
      var C = WL.CONSUMABLES || {};                       // keyed by name (data/consumables.js), not a list
      (Array.isArray(C) ? C : Object.keys(C).map(function (k) { return C[k]; })).forEach(function (c) {
        if (!c || !c.id) return;
        put(c.name, 'item=' + c.id);
        String(c.name || '').split(' / ').forEach(function (part) { put(part, 'item=' + c.id); });
      });
      Object.keys(WL.ITEMS || {}).forEach(function (id) { var it = WL.ITEMS[id]; if (it && it.name) put(it.name, 'item=' + id); });
    }
    var n = String(name || '').trim().toLowerCase(), m;
    if (whRefs[n]) return whRefs[n];
    var bare = n.replace(/\s*\(.*?\)/g, '').trim();             // "Lash of Pain (Succubus)", "Wrack (filler)"
    if (whRefs[bare]) return whRefs[bare];
    if ((m = n.match(/\(([^)]+)\)/)) && whRefs[m[1].trim()]) return whRefs[m[1].trim()];   // "Shadow Trance (Nightfall)": the talent
    // "Spellblasting Potion" for the consumable "Major Spellblasting Potion": a name that ends the same way
    var keys = Object.keys(whRefs).filter(function (x) { return whRefs[x]; });
    var k = bare && keys.filter(function (x) { return x.slice(-bare.length - 1) === ' ' + bare; })[0];
    // the Priority list labels an icon with its whole rule ("Curse of the Elements if missing …"): the longest name it starts with
    if (!k) k = keys.filter(function (x) { return n.indexOf(x + ' ') === 0; }).sort(function (x, y) { return y.length - x.length; })[0];
    return (whRefs[n] = k ? whRefs[k] : null);
  }
  function whLinks() {
    var sel = '#results img.ico, #dockbody img.ico, #dockbody .v3itico';
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (ic) {
      if (ic.hasAttribute('data-v3wh') || ic.closest('a')) return;
      ic.setAttribute('data-v3wh', '');
      var ref = whRefOf(ic.getAttribute('alt') || ic.getAttribute('data-v3name') || '');
      if (!ref) return;
      // The sim's own tooltip is a WoW-style spell tooltip with the sim's ranks and costs (and its custom spells, which
      // Wowhead may not have): it stays, and Ctrl+click opens Wowhead (said at the tooltip's foot).
      if (ic.hasAttribute('data-tip')) {
        ic.setAttribute('data-v3whref', 'https://www.wowhead.com/forever/' + ref);
        ic.setAttribute('data-tip', ic.getAttribute('data-tip') + '<div class="tt-meta v3whhint">Ctrl+click: open on Wowhead</div>');
        return;
      }
      var a = document.createElement('a');
      a.className = 'v3whi';
      a.href = 'https://www.wowhead.com/forever/' + ref;
      a.target = '_blank'; a.rel = 'noopener';
      ic.parentNode.insertBefore(a, ic);
      a.appendChild(ic);
      ic.removeAttribute('title');                         // Wowhead's tooltip instead of the browser's
    });
  }
  // a plain click on a wrapped icon does what the icon did before; with a modifier key it opens Wowhead
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.v3whi');
    if (a && !(e.ctrlKey || e.metaKey || e.shiftKey)) e.preventDefault();
    var w = !a && (e.ctrlKey || e.metaKey) && e.target.closest && e.target.closest('[data-v3whref]');
    if (w) { e.preventDefault(); e.stopPropagation(); window.open(w.getAttribute('data-v3whref'), '_blank', 'noopener'); }
  }, true);

  // ---------- Stat weights for sixtyupgrades (user: "Instead of any pawn export buttons for weights, change it to 60U") ----------
  // sixtyupgrades reads a flat JSON object of stat → worth. Every key it knows is written, in its own order, so a paste
  // replaces all of its weights (a key left out would keep whatever it had). Worth in spell power (spellDamage = 1), as the
  // sim gives its weights. Hit / crit / haste per 1%, not per rating point as for Pawn: sixtyupgrades counts them in %, as
  // the items' tooltips do (the user's own example: crit 9.79, hit 6.4). Shadow / Fire spell power alone are worth spell
  // power times the build's share of damage of that school: the same rule as app.js's Pawn scale and WL.gearValue, so the
  // site ranks items as the sim's own upgrade list does. Stats the sim gives no DPS worth (health, hp5, max mana) are 0,
  // as are Spirit, MP5 and Stamina when they were not measured (they are optional weights). spellPen is the sim's Pierce:
  // that is the penetration stat the items carry ("3 Pierce"), and sixtyupgrades values item stats (Pawn maps it the same).
  var SIXTY_KEYS = ['intellect', 'spirit', 'stamina', 'mana', 'health', 'hp5', 'spellDamage', 'spellPen', 'mp5', 'fireDamage', 'shadowDamage', 'hit', 'crit', 'haste'];
  function sixtyRound(x) {
    if (x == null || !isFinite(x)) return 0;
    var r = Math.round(x * 100) / 100;
    return r || !x ? r + 0 : Math.round(x * 1e4) / 1e4 + 0;   // a small weight keeps 4 decimals rather than reading as 0; + 0: no -0
  }
  function sixtyJson(key) {
    var A = WL.APP, w = A && A.weights[key];
    if (!w || !(w.w.sp > 1e-9)) return '';
    var sp = w.w.sp, share = (A.gbShareOf && A.gbShareOf(key)) || {};
    var per = function (k) { return w.w[k] != null ? w.w[k] / sp : 0; };
    var v = { intellect: per('int'), spirit: per('spi'), stamina: per('sta'), mana: 0, health: 0, hp5: 0, spellDamage: 1, spellPen: per('pierce'),
      mp5: per('mp5'), fireDamage: share.fire || 0, shadowDamage: share.shadow || 0, hit: per('hitPct'), crit: per('critPct'), haste: per('hastePct') };
    var o = {};
    SIXTY_KEYS.forEach(function (k) { o[k] = sixtyRound(v[k]); });
    return JSON.stringify(o, null, 4);
  }
  // app.js's weights card (weightsBlock) carries a "Copy as Pawn scale" button; on this page it becomes the 60U button.
  // Only a button still marked data-pawn is touched, so a redraw with nothing new writes nothing (watchResults' rule).
  function sixtyButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-pawn]'), function (b) {
      b.setAttribute('data-v3sixty', b.getAttribute('data-pawn'));
      b.removeAttribute('data-pawn');                      // app.js's Pawn copy listens for data-pawn
      b.textContent = '60U';
      b.title = 'Copy these stat weights as JSON for sixtyupgrades';
      b.setAttribute('aria-label', 'Copy these stat weights as JSON for sixtyupgrades');
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-v3sixty]');
    if (!b) return;
    var s = sixtyJson(b.getAttribute('data-v3sixty'));
    if (!s) { N.toast('This build has no stat weights yet.', 2400); return; }
    // as the Pawn button did: "Copied" on the button for a moment; where the page may not copy, the text to copy by hand
    var done = function () {
      b.textContent = 'Copied';
      N.toast('Stat weights copied as JSON for sixtyupgrades', 2400);
      setTimeout(function () { b.textContent = '60U'; }, 1500);
    };
    var byHand = function () { window.prompt('Stat weights for sixtyupgrades (JSON):', s); };
    try { navigator.clipboard.writeText(s).then(done, byHand); } catch (x) { byHand(); }
  });

  // ---------- Charts: a shorter name for the raid buff chart (user: "Shorten 'What each raid buff and debuff is worth'") ----------
  // The tab and the menu are text in the page (tools/build-new-html.js V3_EDITS); the chart's heading and its "ready"
  // message are written by app.js / app/new/charts.js, shared with index.html, so they are renamed here as they appear.
  var BUFF_LONG = 'What each raid buff and debuff is worth', BUFF_SHORT = 'Raid buff & debuff value';
  function chartNames() {
    var h = document.querySelector('#chOut h2'), n = h && h.firstChild;
    if (n && n.nodeType === 3 && n.nodeValue.indexOf(BUFF_LONG) === 0) n.nodeValue = BUFF_SHORT + n.nodeValue.slice(BUFF_LONG.length);
  }
  (function () {
    var toast = N.toast;
    if (typeof toast === 'function') N.toast = function (s) { var a = Array.prototype.slice.call(arguments); a[0] = String(s == null ? '' : s).replace(BUFF_LONG, BUFF_SHORT); return toast.apply(this, a); };
  })();

  // ---------- Results > Upgrades: Wowhead links, whole icons, a short tooltip of the sim's own ----------
  // (user: "The icons on the upgrades page seem to be getting cropped ... make that text and the icons a little bigger";
  // "use wowhead links and also keep the tooltip below that shows drop location and dps value? the stats on the second
  // tooltip are redundant"). app.js draws each icon from a 28 px icon sheet in an 18 px box, so only the icon's top left
  // corner showed: it is redrawn from a sheet scaled to its own box. The item's name and icon link to Wowhead, whose
  // tooltip replaces the game-style one with the stats (app.js's, opened by data-gitem); the sim's own lines (where it
  // drops, the DPS it adds, how the sim counts its effect) go in a small box stacked under Wowhead's.
  var NG_PX = 20;
  function ngIconStyle(it) {
    var I = WL.ITEM_ICONS;
    if (!I || !it || it.icon == null || it.icon >= I.names.length) return '';
    var rows = Math.ceil(I.names.length / I.cols);
    return 'background-image:url(' + I.file + ');background-size:' + (I.cols * NG_PX) + 'px ' + (rows * NG_PX) + 'px;background-position:-' +
      (it.icon % I.cols) * NG_PX + 'px -' + Math.floor(it.icon / I.cols) * NG_PX + 'px';
  }
  function upgradeRows() {
    Array.prototype.forEach.call(document.querySelectorAll('#gbNextBody .ngitem[data-gitem]'), function (row) {
      var id = row.getAttribute('data-gitem'), it = WL.ITEMS && WL.ITEMS[id];
      if (!it) return;
      var gx = (row.getAttribute('data-gx') || '').split('\n'), v = row.querySelector('.ngv'), small = v && v.querySelector('small');
      var dps = v ? (v.firstChild && v.firstChild.nodeType === 3 ? v.firstChild.nodeValue : '') + (small ? ' (' + small.textContent.trim() + ')' : '') : '';
      var phase = it.phase ? (WL.PHASE_NAMES || {})[it.phase] || '' : '';
      // gx = source, phase, the stats, "In the sim: …", "N fights": all but the stats, which Wowhead's tooltip lists
      var lines = [gx[0] || (WL.nextGearSource ? WL.nextGearSource(it) : ''), phase, dps.trim()]
        .concat(gx.filter(function (l) { return /^In the sim: /.test(l) || /\bfights$/.test(l); })).filter(Boolean);
      row.removeAttribute('data-gitem');
      row.removeAttribute('data-gx');
      row.setAttribute('data-v3ngid', id);
      row.setAttribute('data-v3ngx', lines.join('\n'));
      var href = 'https://www.wowhead.com/forever/item=' + id;
      var ic = row.querySelector('.gbico'), st = ngIconStyle(it);
      if (ic) {
        if (st) ic.setAttribute('style', st);
        var a = document.createElement('a');
        a.className = 'v3ngwh'; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.tabIndex = -1;   // the name is the link to tab to
        ic.parentNode.insertBefore(a, ic);
        a.appendChild(ic);
      }
      var nm = row.querySelector('span.gbhn');
      if (nm) {
        var na = document.createElement('a');
        na.className = nm.className; na.setAttribute('style', nm.getAttribute('style') || ''); na.href = href; na.target = '_blank'; na.rel = 'noopener';
        na.textContent = nm.textContent;
        nm.parentNode.replaceChild(na, nm);
      }
    });
  }
  var ngFor = null, ngX = 0, ngRaf = 0, ngWatch = window.MutationObserver ? new MutationObserver(function () { ngPlace(); }) : null;
  function ngBox() {
    var t = $('v3ngTip');
    if (!t) {
      t = document.createElement('div');
      t.id = 'v3ngTip'; t.className = 'gbtip v3ngtip'; t.setAttribute('role', 'tooltip');
      document.body.appendChild(t);
    }
    return t;
  }
  function ngShow(row, x) {
    ngFor = row; ngX = x;
    var t = ngBox();
    t.innerHTML = '<div class="gbtipx">' + (row.getAttribute('data-v3ngx') || '').split('\n').map(esc).join('<br>') + '</div>';
    t.style.display = 'block';
    ngPlace();
  }
  function ngHide() { ngFor = null; var t = $('v3ngTip'); if (t) t.style.display = 'none'; }
  // Wowhead's tooltips are made on the first hover and moved with the mouse: each is watched, so the box follows it
  function ngWatchWh() {
    if (!ngWatch) return;
    Array.prototype.forEach.call(document.querySelectorAll('.wowhead-tooltip'), function (t) {
      if (t._v3ng) return;
      t._v3ng = true;
      ngWatch.observe(t, { attributes: true, attributeFilter: ['style', 'data-visible'] });
    });
  }
  // Below both the hovered row and Wowhead's tooltip (which Wowhead puts above the mouse), lined up with Wowhead's, so
  // neither covers the other nor the row being read; above them both near the window's foot. Without Wowhead's
  // tooltip, by the mouse. Written only when it moved, as the watcher above wakes on Wowhead's moves, not on this box's.
  function ngPlace() {
    if (!ngFor) return;
    if (!document.body.contains(ngFor)) { ngHide(); return; }
    var t = $('v3ngTip'), wh = document.querySelector('.wowhead-tooltip[data-visible="yes"]');
    var w = t.offsetWidth, h = t.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, r = ngFor.getBoundingClientRect();
    var q = wh && wh.offsetWidth ? wh.getBoundingClientRect() : null;
    var L = q ? q.left : ngX + 18, T = Math.max(r.bottom, q ? q.bottom : 0) + 4;
    if (T + h > vh - 8) T = Math.min(r.top, q ? q.top : r.top) - h - 4;
    L = Math.max(8, Math.min(L, vw - w - 8)); T = Math.max(8, T);
    if (Math.abs((parseFloat(t.style.left) || 0) - L) > 0.5) t.style.left = L + 'px';
    if (Math.abs((parseFloat(t.style.top) || 0) - T) > 0.5) t.style.top = T + 'px';
  }
  function wireUpgradeTips() {
    var rowOf = function (el) { return el && el.closest ? el.closest('#gbNextBody .ngitem[data-v3ngid]') : null; };
    document.addEventListener('mouseover', function (e) {
      var row = rowOf(e.target);
      if (!row) { if (ngFor) ngHide(); return; }
      ngWatchWh();
      if (row !== ngFor) ngShow(row, e.clientX);
    });
    document.addEventListener('mousemove', function (e) {
      if (!ngFor) return;
      ngX = e.clientX;
      ngWatchWh();
      if (!ngRaf) ngRaf = requestAnimationFrame(function () { ngRaf = 0; ngPlace(); });   // after Wowhead's own move
    });
    document.addEventListener('focusin', function (e) {
      var row = rowOf(e.target);
      if (row && e.target.matches(':focus-visible')) ngShow(row, row.getBoundingClientRect().left);
      else if (ngFor) ngHide();
    });
    window.addEventListener('scroll', function () { if (ngFor) ngHide(); }, true);
    // Wowhead makes its tooltip when an item's data has loaded, maybe after the mouse stopped: watch it as it comes
    if (window.MutationObserver) new MutationObserver(function () { if (ngFor) { ngWatchWh(); ngPlace(); } }).observe(document.body, { childList: true });
    N.on('after:renderNext', function () { upgradeRows(); ngPlace(); });
    upgradeRows();
  }
  function uptimeColumn() {
    var pane = $('dkPane-damage'), tb = pane && pane.querySelector('table.dmgt');
    if (!tb || tb.hasAttribute('data-v3up')) return;
    var grid = pane.querySelector('.uptime');
    if (!grid) return;
    tb.setAttribute('data-v3up', '');
    var items = [], ups = {};
    Array.prototype.forEach.call(grid.querySelectorAll(':scope > .ulabel'), function (lb) {
      var bar = lb.nextElementSibling, n = bar && bar.nextElementSibling;
      if (!n || !n.classList.contains('n')) return;
      var k = plainName(lb.textContent);
      items.push({ k: k, label: lb, pct: n.textContent.trim() });
      ups[k] = n.textContent.trim();
    });
    var used = {}, ncol = 0;
    Array.prototype.forEach.call(tb.rows, function (tr) {
      var cells = tr.cells;
      if (cells.length < 3) { if (cells.length) cells[cells.length - 1].colSpan += 1; return; }   // a spell's maths row
      var head = tr.parentNode.tagName === 'THEAD', c = document.createElement(head ? 'th' : 'td');
      c.className = 'n';
      if (head) { c.textContent = 'Uptime'; c.title = 'Average uptime over all fights: a DoT, curse or effect on the boss, or a buff on you'; }
      else {
        var k = plainName(cells[0].textContent);
        if (ups[k] != null) { upCell(c, ups[k]); used[k] = 1; } else c.textContent = '–';
      }
      tr.insertBefore(c, cells[2]);
      if (head) ncol = tr.cells.length;
    });
    var rest = items.filter(function (x) { return !used[x.k]; }), body = tb.tBodies[0];
    if (rest.length && body && ncol) {
      var sep = document.createElement('tr');
      sep.className = 'v3upsep';
      sep.innerHTML = '<td colspan="' + ncol + '">Buffs and debuffs</td>';   // user: just "Buffs and Debuffs"
      body.appendChild(sep);
      rest.forEach(function (x) {
        var tr = document.createElement('tr');
        tr.className = 'v3uprow';
        var name = document.createElement('td');
        name.innerHTML = x.label.innerHTML;                // its icon and name, as the uptime list showed them
        tr.appendChild(name);
        for (var i = 1; i < ncol; i++) {
          var td = document.createElement('td');
          if (i === 2) upCell(td, x.pct); else { td.className = i === 1 ? '' : 'n'; td.textContent = '–'; }
          tr.appendChild(td);
        }
        body.appendChild(tr);
      });
    }
    // the Uptimes box goes; anything else in it (dazes and stuns per fight) moves under the Spells table
    var box = grid.closest('.box'), spBox = tb.closest('.box');
    if (box && box !== spBox) {
      Array.prototype.forEach.call(box.children, function (ch) {
        if (ch.tagName === 'H3' || ch === grid || ch.contains(grid)) return;
        if (spBox && ch.textContent.trim()) spBox.appendChild(ch);
      });
      var g = box.closest('.g21');
      box.remove();
      var side = g && g.querySelector(':scope > .stack');
      if (side && !side.children.length) side.remove();
      if (g && g.children.length === 1) g.classList.add('one');
    }
  }
  // The analytics' first line (name, race, DPS, pet, stone, talents, Life Taps) repeats the selected ranking row and the
  // Pets column (user: "that same line seems to be repetitive information"); its buttons (Share this build, Rows vs this
  // one, Edit a copy, …, Fold) move to the right end of the tab row, and the line is hidden (v3.css). Moved, not copied.
  function dockActions() {
    var acts = document.querySelector('#dockbar .dtitle > .acts'), tabs = $('dkTabs');
    if (!acts || !tabs) return;
    var old = tabs.parentNode.querySelector(':scope > .v3dkacts');   // dock.js drew the line again: its new buttons replace these
    if (old) old.remove();
    acts.classList.add('v3dkacts');
    tabs.parentNode.insertBefore(acts, tabs.nextSibling);   // beside the tab list, not in it (keys and screen readers)
  }
  // Damage: dock.js ends the tab with "Your pet, Demonic Brand, Touch of the Grave and items are listed with your spells. …",
  // a line about the Spells table drawn far below it (user: "this line can be removed. The info button should be part of
  // the spells table"). Its text moves into the Spells card, behind an (i) on the card's heading. A new <p> without
  // .note, so help.js does not fold it again behind an "(i) more" of its own (no (i) inside an (i)).
  function spellsInfo() {
    var pane = $('dkPane-damage');
    if (!pane) return;
    var note = Array.prototype.filter.call(pane.querySelectorAll('p.note'), function (p) { return /^Your pet, Demonic Brand/.test(p.textContent.trim()); })[0];
    var h = Array.prototype.filter.call(pane.querySelectorAll('.box > h3'), function (x) { return /^Spells\b/.test(x.textContent.trim()); })[0];
    if (!note || !h) return;
    Array.prototype.forEach.call(h.parentNode.querySelectorAll(':scope > .v3spnote, :scope > h3 > .v3info'), function (x) { x.remove(); });
    var txt = document.createElement('p');
    txt.className = 'v3spnote';
    txt.textContent = note.textContent.trim();             // help.js's fold keeps the whole text in textContent
    note.remove();
    h.parentNode.insertBefore(txt, h.nextSibling);
    var b = infoButton(txt);
    b.setAttribute('aria-label', 'About the Spells table');
    h.appendChild(b);
    addNote(b, txt);
  }

  // Talents & rotation: "About this build" was one paragraph folded twice (its <details>, then help.js's "(i) more")
  // (user: "just hides a wall of text. This information can be shown at all times, but needs to be reformatted for easier
  // reading"). It shows always, as a card like the others: the talent points in its heading, the first sentence as the
  // lead, every further sentence as a bullet, and a "Label: …" sentence (Cooldowns: …) as that label over its "; "
  // clauses (only there: elsewhere a clause leans on the one before it). Every word of the note is kept; the old layouts
  // keep their <details>.
  function sentences(text, sep) {
    var out = [], depth = 0, start = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (c === '(' || c === '[') depth++;
      else if ((c === ')' || c === ']') && depth > 0) depth--;
      else if (!depth && sep(text, i)) { out.push(text.slice(start, i + 1).trim()); start = i + 1; }
    }
    if (text.slice(start).trim()) out.push(text.slice(start).trim());
    return out;
  }
  function endOfSentence(t, i) { return /[.!?]/.test(t.charAt(i)) && /^\s+[A-Z]/.test(t.slice(i + 1, i + 3)); }
  function endOfClause(t, i) { return t.charAt(i) === ';' && t.charAt(i + 1) === ' '; }
  function asItem(s) {
    s = s.replace(/;$/, '').trim();
    if (!/[.!?]$/.test(s)) s += '.';
    return esc(s.charAt(0).toUpperCase() + s.slice(1));
  }
  function aboutBuild() {
    var d = document.querySelector('#dockbody .aboutbox > details.bd'), p = d && d.querySelector('p.notes');
    var text = p ? p.textContent.trim() : '';
    if (!text) return;
    var m = /^(\d+\/\d+\/\d+)\.\s*/.exec(text);
    if (m) text = text.slice(m[0].length);
    var all = sentences(text, endOfSentence), html = '<h3>About this build' + (m ? ' <span class="meta">' + esc(m[1]) + '</span>' : '') + '</h3>' +
      '<p class="v3ablead">' + esc(all[0]) + '</p>';
    var items = all.slice(1).map(function (s) {
      var lab = /^([A-Z][A-Za-z ]{2,24}):\s+(.+)$/.exec(s), parts = lab ? sentences(lab[2], endOfClause) : [];
      if (lab) return '<li><b>' + esc(lab[1]) + '</b>' + (parts.length > 1 ? '<ul>' + parts.map(function (x) { return '<li>' + asItem(x) + '</li>'; }).join('') + '</ul>' : ' ' + asItem(parts[0])) + '</li>';
      return '<li>' + asItem(s) + '</li>';
    }).join('');
    if (items) html += '<ul class="v3ab">' + items + '</ul>';
    var box = d.parentNode;
    box.innerHTML = html;
    box.classList.add('v3about');
  }

  // Talents & rotation: app.js writes the Export / Import APL buttons and their note between the priority list and the
  // notes about that list (racial cooldowns and potions, precast, fight timeline), so the cooldown note read as part of the
  // APL help. The APL row and its note go to the end of the card, after the list's own notes.
  function aplLast() {
    var rb = document.querySelector('#dockbody .rotbox'), help = rb && rb.querySelector(':scope > p.aplhelp');
    var row = help && help.previousElementSibling;
    if (!help || rb.lastElementChild === help) return;
    if (row && row.classList.contains('btnrow')) rb.appendChild(row);
    rb.appendChild(help);
  }

  // ---------- Timeline & log: legends drawn with the charts' own marks, the rotation log's height ----------
  // The two charts' legends were sentences ("Coloured = DoT up; red = down …") (user: "actually show the colours, textures,
  // patterns or icons and not just be text"). Each mark is drawn by the chart's own markup and classes (.dtrack's b / u /
  // s / i / em; the timeline's svg classes), so a legend swatch can never drift from what the chart draws. The sentences,
  // every word, move behind an (i) on the card's heading (a <p> without .meta: help.js does not fold it again).
  function legendItem(swatch, label, tip) {
    return '<span class="v3lgi"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + swatch + '<span>' + label + '</span></span>';
  }
  function legendCard(h3Re, noteRe, build) {
    var h = Array.prototype.filter.call(document.querySelectorAll('#dockbody .box > h3'), function (x) { return h3Re.test(x.textContent.trim()); })[0];
    var box = h && h.parentNode, note = box && Array.prototype.filter.call(box.querySelectorAll(':scope > p.meta'), function (p) { return noteRe.test(p.textContent.trim()); })[0];
    if (!note) return;                                       // not drawn, or done since its last render
    Array.prototype.forEach.call(box.querySelectorAll(':scope > .v3lg, :scope > .v3lgnote, :scope > h3 > .v3info'), function (x) { x.remove(); });
    var text = note.textContent.replace(/\s+/g, ' ').trim(), lg = document.createElement('div');
    lg.className = 'v3lg';
    lg.innerHTML = build(box, text);
    var txt = document.createElement('p');
    txt.className = 'v3lgnote';
    txt.textContent = text;
    note.parentNode.replaceChild(lg, note);
    lg.parentNode.insertBefore(txt, lg.nextSibling);
    var b = infoButton(txt);
    b.setAttribute('aria-label', 'How to read this chart');
    h.appendChild(b);
    addNote(b, txt);
  }
  function dotsLegend() {
    legendCard(/^DoTs on the target/, /^Coloured = DoT up/, function (box, text) {
      var colorOf = function (sel, dflt) { var el = box.querySelector(sel); return el && el.style.background ? el.style.background : dflt; };
      var ex = (text.match(/execute phase \(below (\d+%)\)/) || [])[1] || '35%';
      var tr = function (inner, cls) { return '<span class="dtrack v3lgt' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + inner + '</span>'; };
      var bar = '<b style="left:2px;width:calc(100% - 4px);background:' + colorOf('.dtrack > b:not(.dfill)', 'var(--sch-shadow)') + '"></b>';
      var h = legendItem(tr(bar), 'DoT up') +
        legendItem(tr('<u style="left:2px;width:calc(100% - 4px)"></u>'), 'down', 'Down after it was first applied') +
        legendItem(tr('<u class="endgap" style="left:2px;width:calc(100% - 4px)"></u>'), 'down at the end', 'Not re-applied near the end: it no longer paid off before the boss dies') +
        legendItem(tr('<i class="dapp" style="left:50%"></i>', 'v3lgmark'), 'applied') +
        legendItem(tr('<i class="dapp early" style="left:50%"></i>', 'v3lgmark'), 'early refresh', 'Re-applied while it still had time left: the rest of the old one is lost') +
        legendItem(tr('<s style="left:40%"></s><s style="left:60%"></s>', 'v3lgmark'), 'tick') +
        legendItem(tr('<s class="crit" style="left:50%"></s>', 'v3lgmark'), 'crit tick') +
        legendItem(tr('<em style="left:50%"></em>', 'v3lgmark'), 'execute (below ' + ex + ')');
      if (/Filler rows/.test(text)) {
        var fc = colorOf('.dtrack > b.dfill', 'var(--sch-shadow)');
        h += legendItem(tr('<b class="dfill" style="left:3px;width:9px;background:' + fc + '"></b><b class="dfill" style="left:15px;width:9px;background:' + fc + '"></b>'), 'filler cast', 'One block per cast, as long as its cast or channel') +
          legendItem(tr('<b class="dfill" style="left:9px;width:9px;opacity:.5;background:' + fc + '"></b>'), 'instant filler');
      }
      return h;
    });
  }
  function timelineLegend() {
    legendCard(/^Timeline\b/, /^Boss health falls evenly/, function (box, text) {
      // the first two colours of "Your casts" (bars with rx and no opacity: not the auras, instants or hover areas)
      var svg = box.querySelector('.tl-wrap svg'), cols = [];
      if (svg) Array.prototype.some.call(svg.querySelectorAll('rect[fill][rx]:not([opacity])'), function (r) { var f = r.getAttribute('fill'); if (f && f !== 'transparent' && cols.indexOf(f) < 0) cols.push(f); return cols.length > 1; });
      var ex = (text.match(/below (\d+%)/) || [])[1] || '35%';
      var sw = function (inner) { return '<svg class="v3lgsvg" width="28" height="14" viewBox="0 0 28 14" aria-hidden="true">' + inner + '</svg>'; };
      var c = cols[0] || 'var(--sch-shadow)', c2 = cols[1] || c;
      var h = legendItem(sw('<polygon class="hp-ok" points="0,1 28,4 28,14 0,14"/>'), 'boss health', 'Falls evenly over the fight') +
        legendItem(sw('<polygon class="hp-ex" points="0,8 28,11 28,14 0,14"/>'), 'execute (below ' + ex + ')', 'Where Decimation gives its Soul Fire buff') +
        legendItem(sw('<line x1="14" x2="14" y1="0" y2="14" class="exline"/>'), 'execute starts');
      if (svg && svg.querySelector('.tl-mana')) h += legendItem(sw('<polygon class="tl-mana" points="0,6 9,3 19,8 28,5 28,14 0,14"/>'), 'mana');
      h += legendItem(sw('<rect x="1" y="2" width="12" height="10" rx="2" fill="' + esc(c) + '"/><rect x="15" y="2" width="12" height="10" rx="2" fill="' + esc(c2) + '"/>'), 'a cast', 'In the spell\'s colour from the damage split') +
        legendItem(sw('<rect x="8" y="2" width="12" height="10" rx="2" opacity=".6" fill="' + esc(c) + '"/>'), 'instant (its GCD)');
      if (svg && svg.querySelector('.tl-gcd')) h += legendItem(sw('<rect x="2" y="10" width="24" height="3" class="tl-gcd"/>'), 'global cooldown');
      return h + '<span class="v3lgi meta">hover a bar for details</span>';
    });
  }
  // Rotation log: about 20 rows before it scrolls (was 15; user: "make the minimum number of rows displayed a little
  // more"), and "Show all rows" lets the whole log flow in the page, so the page's own scroll reads it (user: "if they
  // scroll the entire web page, they can basically see the full page as this log"). Remembered (wfs.new.v3logAll).
  var LOG_ROWS = 20;
  function logRows() {
    var box = document.querySelector('#dockbody .logbox'), log = box && box.querySelector(':scope > .log');
    if (!log) return;
    var all = !!N.store('v3logAll');
    box.classList.toggle('v3logall', all);
    var row = log.querySelector('tbody tr'), rh = row ? row.getBoundingClientRect().height : 0;
    // measured on a shown row (a hidden tab measures 0): the type size follows the page's font size setting
    if (rh > 0) document.body.style.setProperty('--v3logRowH', rh.toFixed(2) + 'px');
    var n = log.querySelectorAll('tbody tr').length, btn = box.querySelector('.v3logtog');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost sm v3logtog';
      btn.addEventListener('click', function () {
        var on = !N.store('v3logAll');
        N.store('v3logAll', on ? 1 : null);
        logRows();
        // collapsing from far down the page: keep the log's head in view rather than leaving the reader below it
        if (!on) { var b = document.querySelector('#dockbody .logbox'); if (b && b.getBoundingClientRect().top < 0) b.scrollIntoView({ block: 'start' }); }
      });
      var seg = box.querySelector(':scope > .seg');
      if (seg) seg.parentNode.insertBefore(btn, seg.nextSibling); else box.insertBefore(btn, log);
    }
    btn.hidden = n <= LOG_ROWS;
    var label = all ? 'Collapse ▴' : 'Show all ' + n + ' rows ▾';
    if (btn.textContent !== label) btn.textContent = label;   // a same-text write is still a mutation: run() would loop
    btn.setAttribute('aria-expanded', String(all));
    btn.title = all ? 'Back to a scrolling box of about ' + LOG_ROWS + ' rows' : 'Show the whole log in the page (the page scrolls instead of the box)';
  }

  // the analytics' tab row sticks under the Sim bar (both stuck at the top before: the Sim bar covered the tabs); the
  // whole rotation log's head row sticks under both
  function stickUnderSimBar() {
    var bar = $('simBar'), dbar = $('dockbar');
    if (!bar || !window.ResizeObserver) return;
    new ResizeObserver(function () {
      document.body.style.setProperty('--v3simH', bar.offsetHeight + 'px');
      if (dbar) document.body.style.setProperty('--v3dockbarH', dbar.offsetHeight + 'px');
    }).observe(bar);
    if (dbar) new ResizeObserver(function () { document.body.style.setProperty('--v3dockbarH', dbar.offsetHeight + 'px'); }).observe(dbar);
  }
  function watchResults() {
    var pend = false;
    function run() { pend = false; rankBars(); uptimeColumn(); itemIcons(); whLinks(); dockActions(); spellsInfo(); aboutBuild(); aplLast(); dotsLegend(); timelineLegend(); logRows(); sixtyButtons(); dockRanks(); }
    var mo = new MutationObserver(function () { if (!pend) { pend = true; Promise.resolve().then(run); } });   // before the next paint
    ['buildPanel', 'dockbody'].forEach(function (id) { var el = $(id); if (el) mo.observe(el, { childList: true, subtree: true }); });
    run();
    stickUnderSimBar();
  }

  // ---------- the build editor's Start from: a pick loads the build (talents, rotation, pet, sacrifice, stone, ranks) ----------
  // On index.html it waits for its Load button; layout M's step strip (hidden in v3) loaded on a pick. v3 does that here,
  // on the editor's own list (user: "when updating the build, i would expect the Start From dropdown to update the
  // talents"): a mouse pick loads at once; on the closed list the arrow keys only move the choice (Edge fires change for
  // each) and Enter loads, leaving puts the loaded one back. The draft it replaced comes back with Undo for 30 s.
  function wireStartFrom() {
    var sel = $('edFrom'), go = $('edLoadFrom'), A = WL.APP;
    if (!sel || !go || !A || sel.hasAttribute('data-v3from')) return;
    sel.setAttribute('data-v3from', '');
    go.hidden = true;                                      // a pick loads: no Load button
    var undo = document.createElement('button');
    undo.type = 'button'; undo.id = 'v3EdUndo'; undo.hidden = true; undo.textContent = 'Undo';
    undo.title = 'Put back the build that was in the editor before this one';
    go.parentNode.insertBefore(undo, go.nextSibling);
    var mode = null, pending = false, loaded = sel.value, kept = null, timer = 0;
    function load() {
      var ed = A.ed;
      if (!ed) return;
      kept = ed.b ? { b: JSON.parse(JSON.stringify(ed.b)), editing: ed.editing, from: ed.from } : null;
      pending = false;
      go.click();                                         // app.js: edStart(the chosen build) and its message
      loaded = sel.value;
      undo.hidden = !kept;
      clearTimeout(timer);
      timer = kept ? setTimeout(function () { kept = null; undo.hidden = true; }, 30000) : 0;
    }
    sel.addEventListener('pointerdown', function () { mode = 'pointer'; });
    sel.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'Enter') { if (pending) { e.preventDefault(); load(); } return; }
      if (e.altKey || k === 'F4' || k === ' ') { mode = 'open'; return; }   // opens the list: a pick in it is a pick
      if (/^(Arrow|Page)/.test(k) || k === 'Home' || k === 'End' || k.length === 1) mode = 'keys';
    });
    sel.addEventListener('change', function () {
      if (mode !== 'keys') { load(); return; }
      pending = true;
      var o = sel.options[sel.selectedIndex];
      N.toast('Press Enter to start from ' + (o ? '"' + o.text + '"' : 'it'), 2500);
    });
    sel.addEventListener('blur', function () { if (pending) { pending = false; sel.value = loaded; } mode = null; });
    undo.addEventListener('click', function () {
      var d = kept, ed = A.ed;
      kept = null; undo.hidden = true; clearTimeout(timer);
      if (!d || !ed) return;
      ed.b = d.b; ed.editing = d.editing; ed.from = d.from; ed.held = null;   // app.js's editor state, as edStart sets it
      sel.value = loaded = d.from || '';
      var tl = $('edTlOn');
      if (tl) tl.checked = !!d.b.timeline;
      A.renderEditor();
      N.toast('"' + d.b.short + '" is back in the editor', 2500);
    });
  }

  // ---------- Consumables inside Buffs & debuffs (user: the keys 1-7 skipped it) ----------
  // Step 6 (the 6 key, the step links) opens the Buffs tab; Consumables was a tab of its own that no step reached. Its
  // pane now sits under the buffs and debuffs in that tab, with its own heading and count; its tab is hidden, and
  // anything that opens it (a reveal, a link) opens Buffs and scrolls to Consumables. The pane is moved, not copied,
  // so app.js renders it by id as before.
  function mergeConsumables() {
    var pb = $('pane_buffs'), pc = $('pane_cons'), tab = $('tab_cons'), tb = $('tab_buffs');
    if (!pb || !pc || !tab || !tb || pc.parentNode === pb) return;
    var head = document.createElement('h3');
    head.className = 'v3sect'; head.id = 'v3consHead'; head.textContent = 'Consumables ';
    var cnt = $('cnt_cons');
    if (cnt) head.appendChild(cnt);                        // app.js writes the count here by id
    pb.appendChild(head);
    pb.appendChild(pc);
    pc.setAttribute('aria-labelledby', 'v3consHead');
    pc.removeAttribute('role');                            // part of the Buffs tab panel now, not a panel of its own
    var t = tb.firstChild;
    if (t && t.nodeType === 3) t.nodeValue = 'Buffs & consumables ';
    tab.hidden = true;
    tab.setAttribute('aria-hidden', 'true');
    // app.js hides every pane but the chosen tab's (and classic.css's [hidden] is !important): this one shows with its tab
    pc.hidden = false;
    new MutationObserver(function () { if (pc.hidden) pc.hidden = false; }).observe(pc, { attributes: true, attributeFilter: ['hidden'] });
    // before app.js's tab handler (capture): the Consumables tab is the Buffs tab now
    document.addEventListener('click', function (e) {
      if (!(e.target.closest && e.target.closest('#tab_cons'))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (tb.getAttribute('aria-selected') !== 'true') tb.click();
      head.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, true);
  }

  function infoize() {
    // the stats card's short "Sheet = … · Total = …" line says what "More about these numbers" says in full: it goes in there
    var sc = document.querySelector('#settings .statcard'), more = sc && sc.querySelector(':scope > details.cmore'), line = sc && sc.querySelector(':scope > p.meta');
    if (more && line) more.insertBefore(line, more.querySelector('summary').nextSibling);
    Array.prototype.forEach.call(document.querySelectorAll(INFO_SEL), function (el) {
      if (el.hasAttribute('data-v3info') || el.closest('#pane_gear') || el.textContent.trim().length < 40) return;
      if (el.closest('details')) return;                  // already folded away: no (i) inside a fold (user: no nested (i))
      if (el.parentElement && el.parentElement.closest('.v3infotext')) return;          // inside a note already behind an (i)
      Array.prototype.forEach.call(el.querySelectorAll('.v3info'), function (x) { x.remove(); });   // an (i) made inside it before
      Array.prototype.forEach.call(el.querySelectorAll('.v3infotext'), function (x) { x.classList.remove('v3infotext', 'v3open'); x.removeAttribute('data-v3info'); });
      var prev = el.previousElementSibling, b = prev && prev.classList.contains('v3infotext') && prev._v3btn;
      if (!b) b = infoButton(el);
      el._v3btn = b;
      addNote(b, el);
    });
    // Consumables' (i) goes on its tool row, after "one per group · click a slot to choose", instead of on a line of its
    // own; v3.css shows its note right under that row (column.css put the note under all the slots: user, "the text for
    // the consumables info button is at the bottom of the page").
    var cb = document.querySelector('#pane_cons > .v3info'), cmeta = document.querySelector('#pane_cons > .ptools > .meta');
    if (cb && cmeta) cmeta.parentNode.insertBefore(cb, cmeta.nextSibling);
    // a heading's "(…)" (Pet scaling's "(10% SP / 1 AP per 6 SP — measured in Forever)"), with its hover text
    Array.prototype.forEach.call(document.querySelectorAll('#char legend'), function (lg) {
      if (lg.hasAttribute('data-v3info') || lg.closest('#pane_gear') || lg.children.length) return;
      var m = lg.textContent.match(/^(.*?)\s*\((.+)\)\s*$/);
      if (!m) return;
      lg.setAttribute('data-v3info', '');
      var note = document.createElement('p');
      note.className = 'meta';
      note.textContent = m[2] + (lg.title ? '. ' + lg.title : '');
      lg.textContent = m[1] + ' ';
      lg.parentNode.insertBefore(note, lg.nextSibling);
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'v3info'; b.textContent = 'i'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'More about this');
      b._v3notes = [note];
      b.title = note.textContent.slice(0, 500);
      b.addEventListener('click', function () { var on = b.getAttribute('aria-expanded') !== 'true'; note.classList.toggle('v3open', on); b.setAttribute('aria-expanded', String(on)); });
      lg.appendChild(b);
      note.setAttribute('data-v3info', '');
      note.classList.add('v3infotext');
    });
  }

  // ---------- the fight's zones as pills: any number at once (user) ----------
  // app.js keeps reading and writing #zone (Xn's hidden field of comma-joined keys, round 394); the pills stand in for his
  // drop-down of tick boxes, which stays hidden here.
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
  function zoneChips() {
    var sel = $('zone'), A = WL.APP;
    if (!sel || !A || !A.cfg) return;
    var box = $('v3zones');
    if (!box) {
      var lab = sel.closest('.msel') || sel.closest('label') || sel;
      box = document.createElement('div');
      box.id = 'v3zones';
      box.className = 'v3zones';
      box.innerHTML = '<span class="v3zl">Zone <small>(pick any; biome gear checks it)</small></span><span class="v3chips" role="group" aria-label="Zones of the fight">' +
        (WL.ZONE_TYPES || []).filter(function (z) { return z.key; }).map(function (z) {
          return '<label class="v3chip"><input type="checkbox" value="' + esc(z.key) + '"> ' + esc(z.name) + '</label>';
        }).join('') + '</span>';
      lab.classList.add('v3hidden');
      lab.parentNode.insertBefore(box, lab.nextSibling);
      box.addEventListener('change', function () {
        setZones(Array.prototype.map.call(box.querySelectorAll('input:checked'), function (i) { return i.value; }));
        zoneChips();
      });
    }
    var cur = WL.kindList(A.cfg.fight.zone);
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (i) { i.checked = cur.indexOf(i.value) >= 0; i.parentNode.classList.toggle('on', i.checked); });
  }

  // ---------- the Sim bar: your build first, and why Sim! did not run ----------
  // 2026-12-26 (user: the Last run line "isn't reflecting that i sim wrack ds"): layout M's line (app/new/header.js) names
  // only the best build of the run, so a change to the build you play shows nowhere in it. The v3 page puts the build
  // chosen in the character pane first, as its table row has it: "Last run 09:12 · Wrack DS 1,062.6 (Human) · best …".
  function fmt1(x) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function statusBuild() {
    var A = WL.APP, box = $('simStatus'), sel = $('v3dBuild');
    if (!A || !box || !sel || A.running) return;
    var last = box.querySelector('.last'), head = last && last.firstChild;
    if (!head || head.nodeType !== 3 || head.nodeValue.indexOf(' · best ') < 0 || last.querySelector('.v3mine')) return;
    var r = A.mainRow(sel.value), top = A.cmpBuilds()[0];
    if (!r || !top || r.build.key === top.build.key) return;   // the chosen build is the best: the line names it already
    var race = (WL.RACES[r.race] || {}).name || r.race, mine = document.createElement('span');
    mine.className = 'v3mine';
    mine.innerHTML = esc(r.build.short || r.build.name) + ' <b>' + esc(fmt1(r.dps)) + '</b> <span class="meta">(' + esc(race) + ')</span>';
    head.nodeValue = head.nodeValue.replace(' · best ', ' · ');
    last.insertBefore(mine, head.nextSibling);
    last.insertBefore(document.createTextNode(' · best '), mine.nextSibling);
  }
  // Sim! with nothing to run (the settings unchanged, or a chart still running) only writes why into #runMeta, which the
  // v3 page does not show: it looked as if the button did nothing. The reason shows in the Sim bar for a few seconds.
  // app.js ends even an empty run asynchronously (its job pool) and writes the reason into #runMeta after its last redraw:
  // so a click only marks that a run was asked for, and the next text written into #runMeta (watched: setting the same text
  // again counts too) says what came of it. The note is kept here and put back after each redraw of the bar (paintSim).
  var note = { text: '', until: 0, timer: null, asked: 0 };
  function simNote() {
    var A = WL.APP, meta = $('runMeta');
    if (!note.asked || !A || !meta || Date.now() - note.asked > 5000) return;
    var t = meta.textContent || '';
    if (/^Nothing new to simulate/.test(t)) t = 'Already up to date: nothing changed since this run, so Sim! would give the same numbers';
    else if (/^Another run is going/.test(t)) t = t.replace(/ · seed \d+$/, '');
    else { if (!A.running) note.asked = 0; return; }   // "… (starting)" while it runs: wait; a run that ended with results: done
    note.asked = 0;
    note.text = t; note.until = Date.now() + 6000;
    clearTimeout(note.timer);
    note.timer = setTimeout(function () { note.text = ''; A.renderSimStatus(); }, 6000);
    paintNote();
  }
  function paintNote() {
    var box = $('simStatus');
    if (!box || box.querySelector('.v3note') || !note.text || Date.now() > note.until || (WL.APP && WL.APP.running)) return;
    var n = document.createElement('span');
    n.className = 'v3note'; n.setAttribute('role', 'status'); n.textContent = note.text;
    box.insertBefore(n, box.firstChild);
  }
  function paintSim() { statusBuild(); paintNote(); }

  // The race box (#myRace, "Rank for") becomes "Your race"; app/v3/char.js moves it into the character pane. Moving a node
  // keeps app.js's listeners and id, so app.js never notices where it is.
  function arrangeCharacter() {
    var race = document.querySelector('label[for="myRace"]');
    if (!race) return;
    race.title = 'The race you play: the ranking and the gear numbers are for this race. "Each build\'s best race" lists every build with whichever race does the most with it.';
    var lbl = race.querySelector('.lbl');
    if (lbl) lbl.textContent = 'Your race';
  }

  // ---------- gear sets: app.js's own (#gbSetSel, 'wfs.gbSets'), with the v3 bar's behaviour on top ----------
  // Choosing a set wears it (no Load button), Save writes your changes back into the chosen set of yours, a note says when
  // what you wear differs from it, and the choice is kept for the next visit (the items themselves app.js keeps already,
  // 'wfs.gearBuilder'). Every action goes through app.js's buttons, so saving, loading and the two-click delete stay its own.
  function ownSets() {
    try { return JSON.parse(localStorage.getItem('wfs.gbSets') || '[]') || []; } catch (e) { return []; }
  }
  // Key order differs between a saved set and the live builder, so compare with sorted keys.
  function canon(v) {
    if (!v || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  // The set you chose, kept apart from the list's shown value: once what you wear differs from your set, the list shows
  // "<set> · changed" (a hidden option), so choosing the set again is a change and puts it back on (user: "I can't simply
  // equip set 1 again by selecting it to restore the setup" — re-choosing the selected option fires no change event).
  var chosen = null, adoptNext = false, CHANGED = 'v3changed';
  // Your sets are keyed by their place in the list (app.js splices on delete), so after a delete the next set takes the
  // deleted one's value: the name of a deleted chosen set is kept here so the bar shows that nothing is chosen, rather
  // than comparing your gear with (and letting Save overwrite) the set that moved into its place.
  var deletedName = null, delBefore = null;
  function hasOption(sel, v) { return v != null && Array.prototype.some.call(sel.options, function (o) { return o.value === v && o.id !== 'v3SetChanged'; }); }
  function chosenOwn() {
    var v = chosen;
    return /^\d+$/.test(v || '') ? ownSets()[+v] || null : null;
  }
  // app.js's buttons read the list's value: give them the real choice while the placeholder shows.
  function realValue() {
    var sel = $('gbSetSel');
    if (sel && sel.value === CHANGED && chosen != null && hasOption(sel, chosen)) sel.value = chosen;
  }
  function showChanged(sel, s, dirty, label) {
    var opt = $('v3SetChanged');
    if (dirty) {
      if (!opt) {
        opt = document.createElement('option');
        opt.id = 'v3SetChanged'; opt.value = CHANGED; opt.hidden = true;   // shown as the value, never in the open list
        sel.insertBefore(opt, sel.firstChild);
      }
      opt.textContent = label || s.name + ' · changed';
      sel.value = CHANGED;
    } else {
      if (opt) opt.remove();
      if (hasOption(sel, chosen)) sel.value = chosen;
    }
  }
  function wearing() {
    var g = (WL.APP && WL.APP.cfg && WL.APP.cfg.gearBuilder) || {};
    return { slots: g.slots || {}, enchants: g.enchants || {} };
  }
  // A built-in list (Phase 1 BiS, Pre-raid BiS, Max Pre-BiS: "p1:", "bis:", "max:") is compared with what you wore right
  // after it went on, not with the list's data: app.js adds to it on loading (a pre-raid list keeps your other enchants,
  // a staff gets its +65), so the data alone would call a freshly worn list "changed". Kept for the next visit.
  var BUILTIN_KEY = 'wfs.v3builtinWorn';
  function builtinWorn() { try { return JSON.parse(localStorage.getItem(BUILTIN_KEY) || 'null'); } catch (e) { return null; } }
  function keepBuiltinWorn(v) {
    try { localStorage.setItem(BUILTIN_KEY, JSON.stringify({ v: v, worn: canon(wearing()) })); } catch (e) { /* not kept */ }
  }
  function isBuiltin(v) { return /^(p1|bis|max):/.test(v || ''); }
  function updateSetBar() {
    var sel = $('gbSetSel'), save = $('v3SetSave'), note = $('v3SetDirty');
    if (!sel || !save || !note) return;
    // app.js re-renders the options (its own value then falls back to the first set): the choice is ours. "Save as new"
    // and a deleted set are the times app.js's value is the new choice.
    if (adoptNext) deletedName = null;
    if (deletedName == null && (adoptNext || !hasOption(sel, chosen))) { if (sel.value !== CHANGED) chosen = sel.value; adoptNext = false; }
    var s = chosenOwn(), w = wearing(), c = WL.APP && WL.APP.cfg;
    // In a gear mode (each build in its own list) the builder shows a list, not what you wear: saving it into your set
    // would overwrite the set with that list, so Save is off and the note says how to wear the set again.
    // Re-choosing the option already selected fires no change, so in a gear mode app.js's Load button comes back as "Wear it".
    var row = sel.closest('.gbsets'), load = $('gbSetLoad');
    if (row) row.classList.toggle('v3list', !!(c && c.gearMode));
    if (load) load.textContent = 'Wear it';
    if (deletedName != null) {
      // The placeholder keeps the list off any set until you choose one, and choosing then is a change that wears it.
      save.disabled = true;
      note.textContent = 'Gear set "' + deletedName + '" deleted: choose a set in the list to wear it.';
      showChanged(sel, null, true, 'No set chosen');
    } else if (c && c.gearMode) {
      save.disabled = true;
      // Only about a set of yours: with a built-in list chosen, the pane's own line already explains the gear mode.
      // Each build fights in its own list, so nothing chosen here is worn: the list says so ("… · not worn"), and choosing
      // the set (or list) is then a change that wears it (user: "change the app so that selecting the set in the dropdown
      // updates you to that selection"; it was app.js's Load button, "Wear it").
      var co = Array.prototype.filter.call(sel.options, function (o) { return o.value === chosen && o.id !== 'v3SetChanged'; })[0];
      note.textContent = co ? 'Each build fights in its own list now. Choose a set in the list to wear it.' : '';
      showChanged(sel, s, !!co, co ? co.textContent.replace(/\s*\(\d+ items?\)$/, '') + ' · not worn' : '');
    } else if (isBuiltin(chosen)) {
      // user: re-choosing must put back every set, the built-in lists too. A list is never overwritten: Save stays off.
      var bw = builtinWorn(), bo = Array.prototype.filter.call(sel.options, function (o) { return o.value === chosen && o.id !== 'v3SetChanged'; })[0];
      if (!bw || bw.v !== chosen) { keepBuiltinWorn(chosen); bw = builtinWorn(); }   // first visit with this choice: as worn
      var bdirty = !!bo && !!bw && bw.worn !== canon(wearing());
      save.disabled = true;
      note.textContent = bdirty ? 'What you wear differs from "' + bo.textContent + '": choose it again in the list to put it back on, or Save as new.' : '';
      showChanged(sel, null, bdirty, bo ? bo.textContent + ' · changed' : '');
    } else {
      var dirty = !!s && (canon(s.slots || {}) !== canon(w.slots) || canon(s.enchants || {}) !== canon(w.enchants));
      save.disabled = !dirty;
      note.textContent = dirty ? 'What you wear differs from "' + s.name + '": Save keeps it in this set, or choose it again in the list to put it back on.' : '';
      showChanged(sel, s, dirty);
    }
    if (note.title !== note.textContent) note.title = note.textContent;   // the line is cut to one line (v3.css)
    // A deleted choice is forgotten too: its index now names another set, which the next visit would take as yours.
    try { if (chosen != null) localStorage.setItem(SET_KEY, chosen); else localStorage.removeItem(SET_KEY); } catch (e) { /* not kept */ }
  }
  // Whether you are wearing your own gear (Custom with the gear builder on) rather than one of the gear modes' lists. app.js
  // reads it at start ('wfs.v3own') to put you back in your own gear on the next visit.
  function keepOwnGearFlag() {
    var c = WL.APP && WL.APP.cfg;
    if (!c) return;
    try { localStorage.setItem('wfs.v3own', !c.gearMode && c.gearBuilder && c.gearBuilder.on ? '1' : '0'); } catch (e) { /* not kept */ }
  }
  function arrangeGearSets() {
    var sel = $('gbSetSel'), row = sel && sel.closest('.gbsets'), code = document.querySelector('#gear .gbcode');
    if (!row || $('v3SetSave')) return;
    // Sets come before codes: picking what to wear is the common step, pasting a code the rare one.
    if (code && code.parentNode === row.parentNode) row.parentNode.insertBefore(row, code);
    var save = document.createElement('button');
    save.type = 'button'; save.id = 'v3SetSave'; save.textContent = 'Save'; save.disabled = true;
    save.title = 'Save what you wear now into the chosen gear set';
    sel.parentNode.insertBefore(save, sel.nextSibling);
    var note = document.createElement('span');
    note.id = 'v3SetDirty'; note.className = 'v3dirty'; note.setAttribute('role', 'status');
    row.appendChild(note);
    var name = $('gbSetName'), saveAs = $('gbSetSave');
    if (name) name.placeholder = 'Name for a new gear set';
    if (saveAs) saveAs.textContent = 'Save as new';
    // app.js re-renders the options and keeps sel.value; restoring the value here makes it keep yours.
    var last = null;
    try { last = localStorage.getItem(SET_KEY); } catch (e) { last = null; }
    if (last != null && Array.prototype.some.call(sel.options, function (o) { return o.value === last; })) sel.value = last;
    chosen = sel.value;
    sel.addEventListener('change', function () {
      if (sel.value === CHANGED) return;
      chosen = sel.value; deletedName = null;
      var opt = $('v3SetChanged');
      if (opt) opt.remove();
      // In a gear mode (each build in its own BiS list) nothing in the builder is worn: Custom first (the toolbar's own
      // button, as a click there does), then the set goes on. app.js's re-render resets the list's value, so set it again.
      var c = WL.APP && WL.APP.cfg, custom = document.querySelector('[data-qgear="custom"]');
      if (c && c.gearMode && custom) custom.click();
      if (hasOption(sel, chosen)) sel.value = chosen;
      var load = $('gbSetLoad');
      if (load && !load.disabled) load.click();
      if (isBuiltin(chosen)) keepBuiltinWorn(chosen);       // app.js's load is synchronous: this is the list as worn
      updateSetBar();
    });
    // before app.js's own handlers (capture): Wear it and Delete act on the chosen set; Save as new picks the new one
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#gbSetLoad, #gbSetDel, #gbSetSave');
      if (!b) return;
      realValue();
      if (b.id === 'gbSetSave') adoptNext = true;
      // The first Delete click only arms it (app.js's two-click delete): whether a set went is known after its handler.
      if (b.id === 'gbSetDel') delBefore = { v: sel.value, len: ownSets().length, name: (ownSets()[+sel.value] || {}).name };
    }, true);
    // after app.js's own handler (bubble): a set was deleted when the list got shorter
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#gbSetDel'), d = delBefore;
      delBefore = null;
      if (!b || !d || ownSets().length >= d.len) return;
      if (d.v === chosen) { chosen = null; deletedName = d.name || 'set'; }
      else if (/^\d+$/.test(chosen || '') && +chosen > +d.v) chosen = String(+chosen - 1);   // a set below it moved up
      updateSetBar();
    });
    save.addEventListener('click', function () {
      var s = chosenOwn();
      if (!s || !name || !saveAs) return;
      name.value = s.name;          // app.js replaces a set of the same name
      saveAs.click();
    });
    // app.js sets #gbSetSel's value after renderGear returns (gbSetSave), so read it once that has happened.
    N.on('after:renderGear', function () { setTimeout(updateSetBar, 0); keepOwnGearFlag(); });
    N.on('after:renderSetupBar', keepOwnGearFlag);
    updateSetBar();
  }

  // ---------- the keys 1-7 show their number where they go (user: "add a number (similar to build editor)") ----------
  // 1-4 are the build editor's numbered steps already; 5 is the gear (the Character view, its gear set bar), 6 the Buffs &
  // consumables tab, 7 Fight & pets (core's focusStep targets). Same round badge as the editor's steps.
  function keyBadges() {
    var sel = $('gbSetSel');
    [[sel && sel.closest('.gbsets'), 5], [$('tab_buffs'), 6], [$('tab_fight'), 7]].forEach(function (x) {
      var el = x[0];
      if (!el || el.querySelector(':scope > .v3key')) return;
      var i = document.createElement('i');
      i.className = 'v3key'; i.textContent = x[1]; i.setAttribute('aria-hidden', 'true');
      i.title = 'Key ' + x[1];
      el.insertBefore(i, el.firstChild);
      el.setAttribute('aria-keyshortcuts', String(x[1]));
    });
  }

  // ---------- Buffs & consumables: "Approx. DPS value" (user), the switch for the numbers on the tiles and slots ----------
  function worthLabels() {
    Array.prototype.forEach.call(document.querySelectorAll('#char label.cworth'), function (l) {
      Array.prototype.forEach.call(l.childNodes, function (t) {
        if (t.nodeType === 3 && t.nodeValue.trim() === 'DPS worth') t.nodeValue = ' Approx. DPS value';
      });
    });
  }

  // ---------- Fight & pets: the columns at least as wide as "Healed for [1000] hp every [10] sec." (user) ----------
  // The sentence keeps one line (v3.css), so the columns' width is its own: measured once it is shown (0 while the tab or
  // the view is hidden), again when the font size changes it. Its width does not depend on the columns, so no loop.
  function fightColumns() {
    var row = document.querySelector('#pane_fight .v3heal'), cols = row && row.closest('.fcols');
    if (!row || !cols || !window.ResizeObserver) return;
    new ResizeObserver(function () {
      var w = Math.ceil(row.getBoundingClientRect().width);
      if (w > 0 && cols.style.getPropertyValue('--v3fcol') !== w + 'px') cols.style.setProperty('--v3fcol', w + 'px');
    }).observe(row);
  }

  // ---------- talents: a rank not at its maximum shows at a glance (user: "without mousing over the talent first") ----------
  // The editor's badge reads "2/5" (v3.css shows its "/5"); the dock's Talents & rotation trees had only "2" (dock.js, the
  // rank in its tooltip): the same "2/5" there. Written only while it still lacks the "/5".
  function dockRanks() {
    Array.prototype.forEach.call(document.querySelectorAll('#dockbody .treebox .tcell .rk'), function (rk) {
      if (rk.querySelector('i')) return;
      var m = /^(\d+)\/(\d+)$/.exec(rk.title || '');
      if (m && rk.textContent.trim() === m[1]) rk.innerHTML = '<b>' + m[1] + '</b><i>/' + m[2] + '</i>';
    });
  }

  N.module('v3', {
    init: function () {
      buildNav();
      show(remembered(), false);
    },
    ready: function () {
      arrangeCharacter();
      arrangeGearSets();
      mergeConsumables();
      keyBadges();
      worthLabels();
      show(view);
      infoize();
      fightColumns();
      shareMenu();
      shareBox();
      rankNotes();
      wireStartFrom();
      watchResults();
      wireUpgradeTips();
      // the chart box is redrawn whole (innerHTML) by app.js and charts.js: its heading is renamed as it comes
      var co = $('chOut');
      if (co && window.MutationObserver) new MutationObserver(chartNames).observe(co, { childList: true });
      chartNames();
      zoneChips();
      // app.js redraws parts of the column (a preset, Reset, a new run): fold new notes, keep the pills on cfg's zones
      // help.js folds a redrawn note behind "ⓘ more" up to 80 ms later (its throttle), so the note's full text flashed for a
      // moment (user: "enabling buffs briefly flashes some text near the bottom of the stats panel" — #totNote). Folding
      // here, right after the renderer and before the browser paints, closes that gap.
      var fold = function () { var h = N.helpFold; if (h && h.pass) h.pass(); };
      ['render', 'renderTotals', 'initSettings', 'renderSetupBar'].forEach(function (n) { N.on('after:' + n, function () { infoize(); zoneChips(); fold(); }); });
      document.addEventListener('change', function (e) { if (e.target && e.target.id === 'zone') zoneChips(); });
      // layout M repaints the bar outside renderSimStatus too (header.js, at a run's end): every repaint is caught here, before
      // the browser paints it; paintSim changes nothing the second time, so its own changes end the loop
      if ($('simStatus') && window.MutationObserver) new MutationObserver(paintSim).observe($('simStatus'), { childList: true });
      if ($('runMeta') && window.MutationObserver) new MutationObserver(simNote).observe($('runMeta'), { childList: true, characterData: true, subtree: true });
      N.on('after:renderSimStatus', paintSim);
      document.addEventListener('change', function (e) { if (e.target && e.target.id === 'v3dBuild') setTimeout(function () { WL.APP.renderSimStatus(); }, 0); });
      // after app.js's own click handler (it runs first, on the button): a run that did not start says why
      document.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('#runBtn') && !WL.APP.running) note.asked = Date.now();
      }, true);   // capture: before app.js's handler starts the run, so a Stop press is not taken for one
    },
  });
})();
