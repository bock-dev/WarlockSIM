// Tests for the code review of PR #1 (the v3 page), 2026-12-22, in frames of this page (browser only):
//  * gear sets (app/v3/v3.js): your sets are keyed by their place in the list, so deleting the chosen set made the next
//    set take its value; the bar then compared your gear with that set and Save overwrote it. Now the bar shows
//    "No set chosen" after the chosen set is deleted, Save is off, and the kept choice ('wfs.v3gbSet') is forgotten.
//  * the character pane's weights (app/v3/char.js weightsFor): Shadow / Fire spell power by each school's share of ALL the
//    build's damage (app.js gbShareOf, as WL.gearValue, Upgrades and the sixtyupgrades weights), and Spell Penetration.
//  * the gear-change estimate in a gear mode: each build against the list it was simmed in (WL.cfgFor), not the shown one's.
//  * the main-hand picker: a weapon's worth includes the enchant it ends up with (+65 Spell Power on a two-hander) and the
//    off hand a two-hander takes off.
//  * an item you typed in yourself gets no Wowhead link ("item=NaN"); the Build list and the "every build" rail are not
//    rewritten when nothing changed (an open list closed on every render).
//  * the zone (app/app.js readSettings): new.html's single zone box keeps the zones set on the v3 page while it shows their
//    first; choosing another zone there replaces them. The v3 page's multiple box is unchanged.
// The whole test holds T.exclusive (tests/harness.js): its frames write wfs.* keys (gear sets, the gear builder) that the
// other frame tests must not load, and every wfs.* key is put back as it was at the end.
(function () {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function' || typeof location === 'undefined' ||
    !/^https?:$/.test(location.protocol) || typeof Promise === 'undefined') return;

  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function wfsKeys() { var o = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^wfs\./.test(k)) o.push(k); } return o; }
  function snapshot() { var b = {}; wfsKeys().forEach(function (k) { b[k] = localStorage.getItem(k); }); return b; }
  function restore(b) { wfsKeys().forEach(function (k) { localStorage.removeItem(k); }); Object.keys(b).forEach(function (k) { localStorage.setItem(k, b[k]); }); }
  function frame() {
    var f = document.createElement('iframe');
    f.style.cssText = 'position:absolute;left:-9999px;top:0;width:1400px;height:900px;border:0'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f); return f;
  }
  // a NEW document in the frame, ready: WL.APP with results, no run going, the layout's modules ready
  async function ready(f, old) {
    var t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      await sleep(100);
      try {
        var w = f.contentWindow;
        if (w.document === old || w.document.readyState !== 'complete' || !w.WL || !w.WL.APP || !w.WL.NEWUI) continue;
        if (!w.WL.APP.results.length || w.WL.APP.running || w.WL.NEWUI.phase !== 'ready') continue;
        await sleep(600);
        return w;
      } catch (e) { /* the frame is between two documents */ }
    }
    return null;
  }
  var SITE = (function () { try { return new URL('../', document.currentScript.src).href; } catch (e) { return '../'; } })();
  function open(f, url) { var old = null; try { old = f.contentDocument; } catch (e) { } f.src = SITE + url; return ready(f, old); }
  function value(st, w) { return Object.keys(st || {}).reduce(function (s, k) { return s + (w[k] || 0) * (+st[k] || 0); }, 0); }
  function near(a, b, eps) { return isFinite(a) && isFinite(b) && Math.abs(a - b) <= eps; }

  T.async('v3 review: gear sets, weights, estimates, picker, links, zones', function (done) {
    var f = frame();
    T.exclusive(async function () {
      var mine = snapshot();
      try {
        wfsKeys().forEach(function (k) { localStorage.removeItem(k); });
        localStorage.setItem('wfs.tour', '1');
        // three sets of one item each (any items: they only need to differ)
        var ids = Object.keys(WL.ITEMS), pick = function (slot) { return +ids.filter(function (i) { return WL.ITEMS[i].slot === slot; })[0]; };
        localStorage.setItem('wfs.gbSets', JSON.stringify([{ name: 'A', slots: { head: { id: pick('head') } }, enchants: {} },
          { name: 'B', slots: { neck: { id: pick('neck') } }, enchants: {} }, { name: 'C', slots: { back: { id: pick('back') } }, enchants: {} }]));
        var w = await open(f, 'index.html');
        T.ok(!!w && w.document.body.classList.contains('v3'), 'the v3 page (index.html) opens in a frame and gets ready');
        if (!w) return;
        var A = w.WL.APP, d = w.document, V = w.WL.V3CHAR, k = d.getElementById('v3dBuild').value;

        T.group('v3 review: the character pane\'s weights');
        var wt = V.weightsFor(k), W = A.weights[k].w, sh = A.gbShareOf(k);
        // Xn's round 390: the shares are of the build's own Shadow and Fire damage (of all its damage before), so they add up to 1
        T.ok(sh.shadow > 0 && Math.abs(sh.shadow + sh.fire - 1) < 1e-9, k + ': its Shadow / Fire shares are of its own Shadow and Fire damage', JSON.stringify(sh));
        T.ok(near(wt.shadowSp, W.sp * sh.shadow, 1e-9) && near(wt.fireSp, W.sp * sh.fire, 1e-9), 'Shadow / Fire spell power = spell power × the school\'s share (as WL.gearValue)', JSON.stringify([wt.shadowSp, wt.fireSp, W.sp]));
        T.ok('spellPen' in wt, 'Spell Penetration is one of the weights (0 until ticked)', JSON.stringify(Object.keys(wt)));

        T.group('v3 review: the Build list and the rail are written only when they change');
        var sel = d.getElementById('v3dBuild'), o0 = sel.options[0], fit0 = d.querySelector('#v3dFits > *');
        A.renderTotals();
        await sleep(200);
        T.ok(sel.options[0] === o0 && d.querySelector('#v3dFits > *') === fit0, 'a render with nothing new keeps the same option and rail elements');
        T.eq(sel.value, k, 'and the Build list still shows the build');

        // 2026-12-26 (user: the Sim bar "isn't reflecting that i sim wrack ds")
        T.group('v3 review: the Sim bar follows the build you choose');
        var topKey = A.cmpBuilds()[0].build.key, other = Array.prototype.map.call(sel.options, function (o) { return o.value; }).filter(function (v) { return v !== topKey && A.mainRow(v); })[0];
        sel.value = other; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(300);
        var mine = d.querySelector('#simStatus .last .v3mine'), mr = A.mainRow(other);
        T.ok(!!mine && mine.textContent.indexOf(mr.build.short) === 0 && mine.querySelector('b').textContent === mr.dps.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
          'the Last run line names the chosen build and its DPS first', mine ? mine.textContent : 'no .v3mine');
        T.ok(/ · best /.test(d.querySelector('#simStatus .last').textContent), 'and the best build after it');
        T.eq(w.WL.NEWUI.sel, A.id(mr), 'the chosen build\'s row is the selected one (the stat chips show it)');
        sel.value = topKey; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(300);
        T.ok(!d.querySelector('#simStatus .v3mine'), 'the best build chosen: the line names it once, as "best"');

        // 2026-12-26 (user: "stat weights should all use the same scale. So SP is one")
        T.group('v3 review: Results › Stat weights on one scale');
        var tb = d.createElement('tbody'); tb.innerHTML = '<tr>' + A.weightCells(mr.build, { spOne: true }) + '</tr>';
        var cells = tb.querySelectorAll('td'), spw = A.weights[mr.build.key].w;
        T.eq(cells[0].textContent, '1', 'the SP cell is the scale: 1');
        T.ok(/DPS/.test(cells[0].title) && Math.abs(parseFloat(cells[1].textContent) - spw.hitPct / spw.sp) < 0.051, 'its tooltip keeps the DPS; hit is in spell power per 1%', cells[1].textContent);
        tb.innerHTML = '<tr>' + A.weightCells(mr.build) + '</tr>';
        T.eq(tb.querySelector('td').textContent, spw.sp.toFixed(2), 'without the option (the classic page) SP stays DPS per 1');
        sel.value = k; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(300);

        T.group('v3 review: the zone box on the v3 page');
        // Xn's round 394: #zone is a hidden field of comma-joined keys; the v3 page shows pills in place of his drop-down
        var z = d.getElementById('zone'), pills = d.getElementById('v3zones'), tick = function (keys) {
          Array.prototype.forEach.call(pills.querySelectorAll('input'), function (i) { i.checked = keys.indexOf(i.value) >= 0; });
          pills.dispatchEvent(new w.Event('change', { bubbles: true }));
        };
        T.ok(z && z.type === 'hidden' && !!pills && z.closest('.msel').classList.contains('v3hidden'), 'the zone pills stand in for the hidden zone field (its drop-down hidden)');
        tick(['forest', 'snowy']);
        T.eq(A.cfg.fight.zone, 'forest,snowy', 'two zone pills ticked: cfg.fight.zone holds both');
        T.ok(d.querySelector('#zoneMenu [data-mkind="zone:snowy"]').checked, 'and the hidden drop-down\'s boxes follow');
        tick([]);
        T.eq(A.cfg.fight.zone, '', 'none ticked: no zone');

        T.group('v3 review: deleting the chosen gear set');
        var gs = d.getElementById('gbSetSel'), names = function () { return JSON.parse(localStorage.getItem('wfs.gbSets')).map(function (s) { return s.name; }).join(','); };
        gs.value = '0'; gs.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(300);
        T.ok(gs.value === '0' && d.getElementById('v3SetSave').disabled, 'set A chosen and worn: Save off', gs.value);
        var bBefore = JSON.stringify(JSON.parse(localStorage.getItem('wfs.gbSets'))[1]);
        d.getElementById('gbSetDel').click(); d.getElementById('gbSetDel').click();
        await sleep(300);
        T.eq(names(), 'B,C', 'two clicks on Delete: A is gone');
        T.eq(gs.selectedOptions[0] && gs.selectedOptions[0].textContent, 'No set chosen', 'the list shows that no set is chosen (not B, which took A\'s place)');
        T.ok(d.getElementById('v3SetSave').disabled, 'Save is off (it would have written your gear into B)');
        T.ok(/"A" deleted/.test(d.getElementById('v3SetDirty').textContent), 'the note says A was deleted', d.getElementById('v3SetDirty').textContent);
        T.eq(localStorage.getItem('wfs.v3gbSet'), null, 'the kept choice is forgotten (its index names B now)');
        d.getElementById('v3SetSave').click();
        await sleep(200);
        T.ok(names() === 'B,C' && JSON.stringify(JSON.parse(localStorage.getItem('wfs.gbSets'))[0]) === bBefore, 'B is unchanged');
        gs.value = '1'; gs.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(300);
        T.eq(gs.selectedOptions[0] && gs.selectedOptions[0].textContent.replace(/ \(.*/, ''), 'C', 'choosing C afterwards wears it and the list shows it');

        T.group('v3 review: the estimate in each build\'s own list');
        // The run was in a gear mode (each build in its own list); wearing a set made the gear Custom.
        var rc = A.runCfg, off = 0, okAll = true, bad = [], intMoved = 0, cpi = A.cfg.combat.critPerInt;
        T.ok(!!(w.WL.isGearListMode(rc.gearMode) && !A.cfg.gearMode && A.dirty), 'the last run was in a gear mode, the gear is Custom now', rc.gearMode + ' / ' + A.cfg.gearMode);
        A.results.map(function (r) { return r.build.key; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).forEach(function (bk) {
          var e = V.estimate(bk), wb = V.weightsFor(bk);
          if (!e || !wb) return;
          var then = w.WL.cfgFor(e.row.build, rc).gear, want = 0, dd = {};
          Object.keys(wb).forEach(function (s) { dd[s] = (+A.cfg.gear[s] || 0) - (+then[s] || 0); });
          // the sheet's crit holds Intellect's crit, which the Int weight already counts: taken out once (2026-12-22)
          if (dd.int) { intMoved++; dd.critPct -= dd.int * cpi; }
          Object.keys(wb).forEach(function (s) { want += wb[s] * dd[s]; });
          if (JSON.stringify(then) !== JSON.stringify(rc.gear)) off++;
          if (!near(e.dps - e.row.dps, want, 1e-6)) { okAll = false; bad.push(bk + ' ' + (e.dps - e.row.dps) + ' vs ' + want); }
        });
        T.ok(off > 0, 'some builds were simmed in a list other than the shown build\'s (' + off + ')');
        T.ok(okAll, 'every build\'s estimate is from its own list: weights × (your gear − the list it was simmed in), Intellect\'s crit counted once', bad.join('; '));
        T.ok(intMoved > 0, 'some builds\' Intellect changed, so the crit-from-Intellect rule was exercised (' + intMoved + ')');

        T.group('v3 review: a typed-in item has no Wowhead link');
        var g = A.cfg.gearBuilder;
        g.slots.head = { custom: { name: 'Typed hat', slot: 'head', stats: { sp: 5 } } };
        A.gbChanged('test');
        await sleep(300);
        var doll = d.getElementById('v3doll');
        T.ok(/Typed hat/.test(doll.innerHTML) && !/item=NaN/.test(doll.innerHTML), 'the paper doll shows its name, no "item=NaN" link');
        d.querySelector('[data-v3slot="head"]').click();
        await sleep(300);
        T.ok(/Typed hat/.test(d.getElementById('v3pCur').innerHTML) && !/item=NaN/.test(d.getElementById('v3pCur').innerHTML), 'the picker\'s "Wearing" row: its name, no link');
        d.querySelector('#v3pick [data-v3close]').click();

        T.group('v3 review: the main-hand picker counts the enchant and the off hand');
        var SAGE = 22383, TOME = 22253, SP30 = 2504, SP65 = 7662, E = w.WL.ENCHANTS, I = w.WL.ITEMS;
        g.slots.mainHand = { id: SAGE }; g.slots.offHand = { id: TOME }; g.enchants = g.enchants || {}; g.enchants.mainHand = { id: SP30 }; delete g.enchants.offHand;
        A.gbChanged('test');
        await sleep(300);
        d.querySelector('[data-v3slot="mainHand"]').click();
        await sleep(300);
        Array.prototype.forEach.call(d.querySelectorAll('#v3pHands input'), function (i) { if (!i.checked) i.click(); });
        await sleep(300);
        var fx = function (id) { return (w.WL.TRINKET_FX || {})[id] || (w.WL.ITEM_FX || {})[id]; };
        var row2 = Array.prototype.filter.call(d.querySelectorAll('#v3pick [data-v3item]'), function (a) { var it = I[a.getAttribute('data-v3item')]; return it.slot === 'twoHand' && !fx(+a.getAttribute('data-v3item')); })[0];
        var row1 = Array.prototype.filter.call(d.querySelectorAll('#v3pick [data-v3item]'), function (a) { var id = +a.getAttribute('data-v3item'), it = I[id]; return it.slot !== 'twoHand' && id !== SAGE && !fx(id); })[0];
        T.ok(!!row2 && !!row1, 'a two-hander and another one-hander are listed');
        if (row2 && row1) {
          var wk = V.weightsFor(k), base = value(I[SAGE].stats, wk);
          var c2 = I[row2.getAttribute('data-v3item')], c1 = I[row1.getAttribute('data-v3item')];
          var want2 = value(c2.stats, wk) - base + value(E[SP65].stats, wk) - value(E[SP30].stats, wk) - value(I[TOME].stats, wk);
          var want1 = value(c1.stats, wk) - base;                         // a one-hander keeps Spell Power +30 and the off hand
          T.ok(near(parseFloat(row2.querySelector('.g').textContent), want2, 0.051), c2.name + ': its stats, +65 Spell Power for +30, minus the off hand (' + want2.toFixed(1) + ')', row2.querySelector('.g').textContent);
          T.ok(near(parseFloat(row1.querySelector('.g').textContent), want1, 0.051), c1.name + ': its stats only (' + want1.toFixed(1) + ')', row1.querySelector('.g').textContent);
        }
        d.querySelector('#v3pick [data-v3close]').click();

        // Xn's round 394 gives new.html several zones too (his drop-down of tick boxes), so zones set on the v3 page show there whole
        T.group('v3 review: new.html shows the zones set on the v3 page');
        var n = await open(f, 'new.html');
        T.ok(!!n && !n.document.body.classList.contains('v3'), 'new.html opens in the frame (the new layout, not the v3 page)');
        if (!n) return;
        var NA = n.WL.APP, nz = n.document.getElementById('zone');
        NA.cfg.fight.zone = 'forest,snowy';
        NA.initSettings();
        T.eq(nz.value, 'forest,snowy', 'two zones set (as on the v3 page): its zone field holds both');
        T.ok(n.document.querySelector('#zoneMenu [data-mkind="zone:forest"]').checked && n.document.querySelector('#zoneMenu [data-mkind="zone:snowy"]').checked, 'and both are ticked in its drop-down');
        NA.readSettings();
        T.eq(NA.cfg.fight.zone, 'forest,snowy', 'reading the settings keeps both');
      } catch (e) {
        T.ok(false, 'v3 review test stopped', String(e && e.stack || e));
      } finally {
        try { f.remove(); } catch (e) { /* gone already */ }
        restore(mine);
      }
    }).then(done, done);
  });
})();
