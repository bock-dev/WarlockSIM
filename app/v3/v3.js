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
  var VIEWS = [['char', 'Character'], ['raid', 'Raid & fight'], ['res', 'Results']];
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
      b.setAttribute('aria-current', b.getAttribute('data-v3') === v ? 'page' : 'false');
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

  function buildNav() {
    var row = document.querySelector('.app > header .hrow');
    if (!row || $('v3views')) return;
    var nav = document.createElement('nav');
    nav.id = 'v3views';
    nav.className = 'v3views';
    nav.setAttribute('aria-label', 'Views');
    nav.innerHTML = VIEWS.map(function (x) {
      return '<button type="button" data-v3="' + x[0] + '" aria-current="false">' + x[1] + '</button>';
    }).join('');
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v3]');
      if (b) show(b.getAttribute('data-v3'));
    });
    var h1 = row.querySelector('h1');
    row.insertBefore(nav, h1 ? h1.nextSibling : row.firstChild);
  }

  // The race box and the gear sums move into the character pane. Moving a node keeps app.js's listeners and ids, and app.js
  // fills both by id, so it never notices where they are.
  function arrangeCharacter() {
    var gear = $('gear'), doll = gear && gear.querySelector('.gbdoll'), race = document.querySelector('label[for="myRace"]');
    if (race && gear && !$('v3who')) {
      var who = document.createElement('div');
      who.id = 'v3who';
      who.className = 'v3who';
      race.title = 'The race you play: the ranking and the gear numbers are for this race. "Each build\'s best race" lists every build with whichever race does the most with it.';
      var lbl = race.querySelector('.lbl');
      if (lbl) lbl.textContent = 'Your race';
      who.appendChild(race);
      gear.insertBefore(who, gear.firstChild);
    }
    var mid = $('gbMid'), right = $('gbRight');
    if (doll && mid && right && mid.parentNode !== doll) doll.insertBefore(mid, right);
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
  function chosenOwn() {
    var sel = $('gbSetSel'), v = sel ? sel.value : '';
    return /^\d+$/.test(v) ? ownSets()[+v] || null : null;
  }
  function wearing() {
    var g = (WL.APP && WL.APP.cfg && WL.APP.cfg.gearBuilder) || {};
    return { slots: g.slots || {}, enchants: g.enchants || {} };
  }
  function updateSetBar() {
    var sel = $('gbSetSel'), save = $('v3SetSave'), note = $('v3SetDirty');
    if (!sel || !save || !note) return;
    var s = chosenOwn(), w = wearing(), c = WL.APP && WL.APP.cfg;
    // In a gear mode (each build in its own list) the builder shows a list, not what you wear: saving it into your set
    // would overwrite the set with that list, so Save is off and the note says how to wear the set again.
    // Re-choosing the option already selected fires no change, so in a gear mode app.js's Load button comes back as "Wear it".
    var row = sel.closest('.gbsets'), load = $('gbSetLoad');
    if (row) row.classList.toggle('v3list', !!(c && c.gearMode));
    if (load) load.textContent = 'Wear it';
    if (c && c.gearMode) {
      save.disabled = true;
      note.textContent = 'Each build fights in its own list now (the gear buttons above). "Wear it" puts the chosen set on.';
    } else {
      var dirty = !!s && (canon(s.slots || {}) !== canon(w.slots) || canon(s.enchants || {}) !== canon(w.enchants));
      save.disabled = !dirty;
      note.textContent = dirty ? 'What you wear differs from "' + s.name + '": Save keeps it in this set.' : '';
    }
    try { localStorage.setItem(SET_KEY, sel.value); } catch (e) { /* not kept */ }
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
    sel.addEventListener('change', function () {
      var load = $('gbSetLoad');
      if (load && !load.disabled) load.click();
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

  N.module('v3', {
    init: function () {
      buildNav();
      show(remembered(), false);
    },
    ready: function () {
      arrangeCharacter();
      arrangeGearSets();
      show(view);
    },
  });
})();
