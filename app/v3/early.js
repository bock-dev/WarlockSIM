// app/v3/early.js (v3.html only): loaded right after app/new/core.js, before the modules start (app/app.js starts their
// init, so app/v3/v3.js would be too late).
// The Layout editor arranges layout M's regions, which v3 does not have (its button is hidden there): a layout saved on
// index.html piled the Results view up in v3 (user: "the results tab has many overlapping elements"). v3 neither reads
// nor writes that setting, so index.html keeps its own.
(function () {
  'use strict';
  var N = window.WL && WL.NEWUI;
  if (!N || !N.store) return;
  var store = N.store;
  N.store = function (key) {
    if (key === 'layout') return null;
    return store.apply(N, arguments);
  };
})();
