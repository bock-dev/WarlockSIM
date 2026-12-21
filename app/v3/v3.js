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
  var N = WL.NEWUI, KEY = 'wfs.v3view';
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

  N.module('v3', {
    init: function () {
      buildNav();
      show(remembered(), false);
    },
    ready: function () {
      arrangeCharacter();
      show(view);
    },
  });
})();
