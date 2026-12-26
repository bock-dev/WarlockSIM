// Builds the pages made from the partials in app/new/html/ (round 322):
//   index.html  the v3 page, the front page (since 2026-12-22: the fork is hosted on GitHub Pages, which serves index.html
//               for the site's address; it was v3.html before),
//   new.html    the new layout ("layout M"; it was the front page index.html from round 370 until v3 took its place),
//   v3.html     only a forward to the front page for old links and bookmarks of v3.html (keeping "?..." and "#...").
//
//   node tools/build-new-html.js           writes new.html, index.html and v3.html
//   node tools/build-new-html.js --check   writes nothing; exit code 1 when a page is not what the partials make,
//                                          or when a partial is missing, included twice or not included at all
//
// The page frame is app/new/html/00-shell.html. A directive <!--#include NAME.html--> is replaced by that partial (a partial
// may include partials). Every partial in the folder must be included exactly once. Each included part is framed by the
// comments <!-- partial: NAME.html --> and <!-- /partial: NAME.html --> so you can see in new.html where it comes from, and
// the page gets a header comment saying that it is generated. The pages are committed and served as they are (no build at
// run time). tests/test-new-layout.js repeats this build (in the browser too) and fails when a page is out of date.
'use strict';
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'app', 'new', 'html');
const SHELL = '00-shell.html';
const OUT = path.join(ROOT, 'new.html');
const BANNER = '<!-- GENERATED FILE: tools/build-new-html.js makes new.html from app/new/html/*.html. Do not edit new.html by hand:\n' +
  '     edit the partials, then run  node tools/build-new-html.js  (with --check it only tests that the pages are up to date). -->\n';

// read(name) -> the partial's text, or null when there is no such file. Returns { html, used: { name: times } }.
function build(read) {
  const used = {};
  function expand(name, stack) {
    if (stack.indexOf(name) >= 0) throw new Error('include loop: ' + stack.concat(name).join(' > '));
    const text = read(name);
    if (text == null) throw new Error('missing partial: ' + name + (stack.length ? ' (included by ' + stack[stack.length - 1] + ')' : ''));
    used[name] = (used[name] || 0) + 1;
    return text.replace(/\r\n/g, '\n').replace(/<!--#include\s+([\w.-]+)\s*-->/g, function (m, inc) {
      return '<!-- partial: ' + inc + ' -->\n' + expand(inc, stack.concat(name)).replace(/\n$/, '') + '\n<!-- /partial: ' + inc + ' -->';
    });
  }
  let html = expand(SHELL, []);
  const dt = /^<!DOCTYPE html>\n/i.exec(html);
  html = dt ? dt[0] + BANNER + html.slice(dt[0].length) : BANNER + html;
  return { html: html, used: used };
}

// The v3 page (v3.html from 2026-12-21, index.html since 2026-12-22; user: "the gear selection panel should mimic wow
// character pane in game and should be the main focus"): layout M with one more stylesheet and one more module, app/v3/.
// Same partials, same ids, same app.js, so every feature keeps working; v3.js only arranges the regions into the
// Character / Raid & fight / Results views. It is a transform of new.html's text rather than a second shell, so the two
// pages can never drift apart. Each anchor must be found exactly once: when the shell changes under it, the build stops
// instead of writing a v3 page without its layout.
const V3_OUT = path.join(ROOT, 'index.html');
// v3.html, where the v3 page was before it became the front page: shared links ("?..." settings, "#share=..." builds) and
// bookmarks of it must keep working, so it forwards to ./ with both parts; without scripts the meta refresh and the plain
// link still get there (without the parts). Same pattern as new.html's forward of rounds 370-2026-12-21.
const V3_FORWARD = path.join(ROOT, 'v3.html');
const V3_FORWARD_HTML = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
  "<title>Xn's Warlock Sim - Fork by Bock</title>\n" +
  '<!-- GENERATED FILE (tools/build-new-html.js). The v3 page is the front page now (index.html, the address without a file\n' +
  '     name). This page only sends old links and bookmarks of v3.html there, keeping "?..." (settings) and "#..." (share links). -->\n' +
  "<script>location.replace('./' + location.search + location.hash);</script>\n" +
  '<meta http-equiv="refresh" content="0; url=./">\n<link rel="canonical" href="./">\n</head>\n' +
  "<body><p><a href=\"./\">Xn's Warlock Sim - Fork by Bock</a></p></body>\n</html>\n";
const V3_EDITS = [
  // v3.css, then Wowhead's tooltip script (user: "wowhead linked tooltips"): it shows an item's tooltip over any link to its
  // wowhead.com/forever/item=<id> page (app/v3/char.js makes item names such links); no colours, icons or renaming of
  // its own. Without the network it just does not load and the names stay plain links.
  ['<link rel="stylesheet" href="app/new/charts.css">', '<link rel="stylesheet" href="app/new/charts.css">\n<link rel="stylesheet" href="app/v3/v3.css">\n' +
    '<script src="app/v3/wh-config.js"></script>\n<script src="https://wow.zamimg.com/js/tooltips.js" async></script>'],
  // Xn's round 381 policy (app/new/theme.js) runs only the site's own scripts: the v3 page names Wowhead's hosts for it, before
  // theme.js runs (a policy can only be made stricter once it is set), so the tooltip script above can load
  ['<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="wfs-script-src" content="https://wow.zamimg.com https://nether.wowhead.com">'],
  // before the modules start: v3 ignores layout M's saved region layout (app/v3/early.js)
  ['<script src="app/new/core.js"></script>', '<script src="app/new/core.js"></script>\n<script src="app/v3/early.js"></script>'],
  ['<script src="app/new/boot.js"></script>', '<script src="app/v3/v3.js"></script>\n<script src="app/v3/char.js"></script>\n<script src="app/new/boot.js"></script>'],
  ['<body>', '<body class="v3">'],
  // the fork's name and repository (user: "Change the title to Xn's Warlock Sim - Fork by Bock"; "the github link should be
  // updated to this fork's URL"). The patch notes and rule book links still go to the original repository's files.
  // "Show all races" is "Compare races" (user: "unclear what this is supposed to achieve"): in v3 it opens every build's
  // race sub-rows (app/new/ranking.js), and your race stays the one picked on the Character view
  ['<label class="c" for="allRaces" title="Open every build\'s other races and its no-race baseline under its row. The pill next to each race still opens or closes one build."><input id="allRaces" type="checkbox"> Show all races</label>',
    '<label class="c" for="allRaces" title="Compare races: under every build, a row for each other race and one with no race (the baseline), with its DPS and how it compares to the build\'s own row. Your race (Character view) does not change. The +4 races pill on a build opens or closes just that build."><input id="allRaces" type="checkbox"> Compare races</label>'],
  ['Show all races opens them for every build.', 'Compare races (above the table) opens them for every build.'],
  ['(or Show all races above the table)', '(or Compare races above the table)'],
  // the raid buff chart's name, shorter (user: "Shorten 'What each raid buff and debuff is worth' to something more
  // concise"): its tab, its menu entry and the Charts intro; app/v3/v3.js renames the heading app.js draws
  ['you have off">What each raid buff and debuff is worth</button>', 'you have off">Raid buff &amp; debuff value</button>'],
  ['<option value="buffs">What each raid buff and debuff is worth</option>', '<option value="buffs">Raid buff &amp; debuff value</option>'],
  ['<b>What each raid buff and debuff is worth</b>', '<b>Raid buff &amp; debuff value</b>'],
  // Fight & pets (user): "Iterations" for the fight count, and the healing as one sentence, "Healed for [1000] hp every
  // [10] sec." (v3.css keeps it on one line and app/v3/v3.js makes its column at least that wide). Same ids, so app.js
  // and column.js read and mark them as before.
  ['<label class="f" for="iterations">Fights per combo<input',
    '<label class="f" for="iterations" title="How many fights are simulated for each build and race. More iterations give steadier numbers (a smaller ±) but a slower Sim!.">Iterations<input'],
  ['<label class="f" for="healAmount" title="Health you are healed for each time. 0 = nobody heals you.">Healed for (health)<input id="healAmount" type="number" min="0" step="100"></label>',
    '<div class="v3heal"><label for="healAmount" title="Health you are healed for each time. 0 = nobody heals you.">Healed for <input id="healAmount" type="number" min="0" step="100"></label> <span>hp</span>'],
  ['<label class="f" for="healEvery" title="Seconds between two heals; the first one comes after this many seconds.">… every (s)<input id="healEvery" type="number" min="0" step="1"></label>',
    '<label for="healEvery" title="Seconds between two heals; the first one comes after this many seconds.">every <input id="healEvery" type="number" min="0" step="1"></label> <span>sec.</span></div>'],
  // the keys 1-7 (user: every place they go shows its number): in v3 the gear has a view of its own (Character), so 5
  // goes there and this view of the column is 6-7 (app/v3/v3.js puts the numbers on the gear set bar and the tabs)
  ['data-view="char" aria-selected="true">Character &amp; fight<span class="sn" aria-hidden="true">5–7</span>',
    'data-view="char" aria-selected="true">Character &amp; fight<span class="sn" aria-hidden="true">6–7</span>'],
  ["<title>Xn's Forever Warlock Sim</title>", "<title>Xn's Warlock Sim - Fork by Bock</title>"],
  ["<h1>Xn's Forever Warlock Sim</h1>", "<h1>Xn's Warlock Sim - Fork by Bock</h1>"],
  ['<a href="https://github.com/XNWLK/WarlockSIM" target', '<a href="https://github.com/bock-dev/WarlockSIM" target'],
  // the fork's patch notes: its v283+ entries above Xn's own (up to v282), which Xn's file does not have
  ['href="https://github.com/XNWLK/WarlockSIM/blob/main/PATCHNOTES.md"', 'href="https://github.com/bock-dev/WarlockSIM/blob/main/PATCHNOTES.md"'],
  // one font on v3 (v3.css sets the titles in IBM Plex Sans), so Cinzel is not downloaded
  ['&family=Cinzel:wght@600&display=swap', '&display=swap'],
  [BANNER, BANNER.replace('makes new.html', 'makes new.html and index.html (v3)').replace('Do not edit new.html', 'Do not edit new.html or index.html')],
];
function toV3(html) {
  return stampAssets(V3_EDITS.reduce(function (out, e) {
    const n = out.split(e[0]).length - 1;
    if (n !== 1) throw new Error('index.html (v3): expected "' + e[0].split('\n')[0].slice(0, 60) + '" once in the page, found it ' + n + ' times');
    return out.replace(e[0], function () { return e[1]; });
  }, html));
}

// The v3 page: every local script and stylesheet with ?v=<its content's hash> (user: "I'm not seeing the updates applied").
// A browser keeps a file it has under the same address; a changed file gets a new address, so the page loads it. From
// the file's content, so a rebuild without changes writes the same page (--check stays quiet).
function stampAssets(html) {
  const crypto = require('crypto');
  return html.replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)=")((?:app|data|engine)\/[^"?#]+\.(?:js|css))(")/g, function (m, pre, file, post) {
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs)) return m;
    return pre + file + '?v=' + crypto.createHash('sha1').update(fs.readFileSync(abs)).digest('hex').slice(0, 10) + post;
  });
}

// Writes through a temporary file, then renames: several builders may run at once and a reader never sees half a file.
function writeAtomic(file, text) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, text);
  try { fs.renameSync(tmp, file); } catch (e) { fs.copyFileSync(tmp, file); fs.unlinkSync(tmp); }
}

// Compares a committed page with what the partials make; returns a problem line or null.
function stale(file, want) {
  const name = path.basename(file);
  const have = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
  if (have == null) return name + ' does not exist: run node tools/build-new-html.js';
  if (have === want) return null;
  const a = have.split('\n'), b = want.split('\n');
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return name + ' is out of date (first difference at line ' + (i + 1) + '): run node tools/build-new-html.js' +
    '\n  ' + name + ':      ' + JSON.stringify((a[i] || '').slice(0, 120)) + '\n  the partials:  ' + JSON.stringify((b[i] || '').slice(0, 120));
}

function partials() { return fs.readdirSync(DIR).filter(function (f) { return /\.html$/.test(f); }).sort(); }
function readPartial(name) { const p = path.join(DIR, name); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; }

function main() {
  const check = process.argv.indexOf('--check') >= 0, problems = [];
  let res, v3;
  try { res = build(readPartial); v3 = toV3(res.html); } catch (e) { console.log('build-new-html: ' + e.message); process.exit(1); }
  partials().forEach(function (f) {
    if (!res.used[f]) problems.push(f + ' is not included anywhere (its markup would be missing from the pages)');
    else if (res.used[f] > 1) problems.push(f + ' is included ' + res.used[f] + ' times (its ids would be doubled)');
  });
  if (!check) {
    if (problems.length) { problems.forEach(function (p) { console.log('build-new-html: ' + p); }); process.exit(1); }
    writeAtomic(OUT, res.html);
    writeAtomic(V3_OUT, v3);
    writeAtomic(V3_FORWARD, V3_FORWARD_HTML);
    console.log('build-new-html: wrote new.html (' + res.html.length + ' characters from ' + Object.keys(res.used).length + ' partials), index.html (v3) and v3.html (a forward)');
    return;
  }
  [stale(OUT, res.html), stale(V3_OUT, v3), stale(V3_FORWARD, V3_FORWARD_HTML)].forEach(function (p) { if (p) problems.push(p); });
  if (problems.length) { problems.forEach(function (p) { console.log('build-new-html --check: ' + p); }); process.exit(1); }
  console.log('build-new-html --check: new.html, index.html (v3) and v3.html are up to date (' + Object.keys(res.used).length + ' partials)');
}

if (require.main === module) main();
else module.exports = { build: build, toV3: toV3, BANNER: BANNER, SHELL: SHELL, V3_FORWARD_HTML: V3_FORWARD_HTML };
