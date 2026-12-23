// No-DPS enchants (user, 2026-12-21: "non-combat / dps increasing enchants should be included (ie. speed, resistances etc)"):
// data/item-db.js keeps the enchants with no stat the sim uses, flagged noDps, so the gear pickers can offer them. They
// must exist for the slots that have them (boots' Minor Speed, cloak resistances), carry no sheet stat, and wearing one must
// leave the sheet and the gear code as they were — the sim gives them no worth, so nothing may sneak a number in.
(function () {
  T.run('No-DPS enchants: in the list, worth nothing on the sheet', function () {
    var E = WL.ENCHANTS, ids = Object.keys(E), SPEED = 911, FIRE15 = 2619;
    var no = ids.filter(function (id) { return E[id].noDps; });
    var on = function (s) { return no.filter(function (id) { return E[id].slots.indexOf(s) >= 0; }); };
    T.ok(on('feet').length > 0 && on('back').length > 0, 'noDps enchants for boots (' + on('feet').length + ') and cloaks (' + on('back').length + ')');
    T.ok(E[SPEED] && E[SPEED].noDps && E[SPEED].slots.join() === 'feet' && /movement speed/.test(E[SPEED].text) && E[SPEED].wh === 'spell=13890',
      'Minor Speed (911): boots, its Wowhead Forever text and spell');
    T.ok(E[FIRE15] && E[FIRE15].noDps && E[FIRE15].slots.join() === 'back', '+15 Fire Resistance (2619): cloaks');
    T.eq(no.filter(function (id) { return Object.keys(E[id].stats || {}).some(function (k) { return E[id].stats[k]; }); }).length, 0,
      'no noDps enchant carries a stat');
    T.ok(no.every(function (id) { return WL.enchantPhase(id) >= 1; }), 'each has a phase (the picker filters by it)');

    var c = JSON.parse(JSON.stringify(WL.DEFAULT_CONFIG));
    var fit = function (s) { return +Object.keys(WL.ITEMS).filter(function (id) { return WL.gearFits(s, WL.ITEMS[id]); })[0]; };
    var gb = { slots: { feet: { id: fit('feet') }, back: { id: fit('back') } }, enchants: {}, manual: {} };
    var g2 = JSON.parse(JSON.stringify(gb)); g2.enchants = { feet: { id: SPEED }, back: { id: FIRE15 } };
    var a = WL.gearSheet(gb, c), b = WL.gearSheet(g2, c);
    T.ok(b.enchUsed.indexOf('feet') >= 0 && b.enchUsed.indexOf('back') >= 0, 'both are worn (the sheet counts them as on)');
    T.eq(JSON.stringify(b.sheet), JSON.stringify(a.sheet), 'the sheet is the same with or without them');

    var back = WL.decodeGear(WL.encodeGear(g2));
    T.ok(back.enchants.feet && back.enchants.feet.id === SPEED && back.enchants.back && back.enchants.back.id === FIRE15 && !back.ignored.length,
      'a gear code with them round-trips');
  });
})();
