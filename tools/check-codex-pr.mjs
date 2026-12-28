#!/usr/bin/env node
// Prüfskript für Bild-Pull-Requests von Codex (lokal und in .github/workflows/pr-check.yml, wird nicht mit der
// App ausgeliefert).
//
//   node tools/check-codex-pr.mjs [--code] [basis] [ziel]
//   z. B. git fetch origin && node tools/check-codex-pr.mjs origin/main origin/codex/bilder-p6
//
// Verglichen wird ziel mit dem gemeinsamen Stand von basis und ziel (git diff basis...ziel).
// Standard: basis = origin/main, ziel = HEAD. Ohne Abhängigkeiten, nur Node und git. Der Code des PRs wird nie
// ausgeführt: Das Skript liest nur Git-Objekte (git diff/show/ls-tree).
//
// Bild-Modus (Standard, für codex/…-Branches und Fork-PRs). Erlaubt sind nur:
//   - img/exercises/<id>-<n>.webp    Mann, neu oder geändert: RIFF/WEBP-Kopf, 800 × 800 px, kleiner als 100 KB
//   - img/exercises/w/<id>-<n>.webp  Frau, gleiche Prüfung
//   - data/images.js                 nur Zeilen der Form  'id': 2,  (in IMAGES bzw. IMAGES_W)
//   - sw.js                          nur Bildzeilen  './img/exercises/<id>-<n>.webp',  und die Zeile mit VERSION
//   - docs/BILD-PROMPTS.md, TASKS.md  hinzugefügte Zeilen ohne HTML-Tags und ohne Liquid ({{ … }}, {% … %})
//
// Code-Modus (--code, für Pull Requests von Claude Code, die Code ändern dürfen): Nur die harten Regeln unten
// (GitHub Pages/Jekyll, Domain, Git-Steuerdateien, Workflows, Symlinks), der Precache-Abgleich und die
// HTML-/Liquid-Prüfung der .md-Dateien. Code-Änderungen selbst prüft dort der Mensch im Review.
//
// BLOCKIERT (Rückgabe 3, „nie mergen“) – in beiden Modi:
//   - .nojekyll ändern oder löschen, _config.yml, _layouts/, _includes/ und jeder Pfad mit „_“ am Anfang eines
//     Namens (GitHub Pages würde sie ausliefern bzw. Jekyll wieder einschalten)
//   - .github/… (Workflows, Einstellungen), CNAME (Domain), .gitattributes, .gitmodules, .well-known/…
//   - Symlinks und Submodule
//   - Precache-Zeilen in sw.js ('./img/exercises/<id>-<n>.webp'), deren Datei im Ziel-Stand fehlt oder die nicht
//     zu IMAGES (Mann) in data/images.js gehört (sonst schlägt die Installation des Service Workers fehl, und
//     die App bekommt keine Updates mehr)
// BLOCKIERT nur im Bild-Modus:
//   - jede andere Datei mit ausführbarem oder aktivem Inhalt: .js/.mjs/.cjs (außer den erlaubten Zeilen in
//     data/images.js und sw.js), .html/.htm/.xhtml, .svg, .xml, .css, .json, .webmanifest, .wasm, manifest…
//   - jede andere Zeile in data/images.js oder sw.js (z. B. Logik des Service Workers)
// Regel für die .md-Dateien (geprüft wird jede hinzugefügte Zeile, Warnung):
//   - {{  oder  {%  (Liquid-Vorlagen).
//   - jedes  <  , auf das ein Buchstabe, „/“, „!“ oder „?“ folgt (Tag, End-Tag, Kommentar, Doctype), AUSSER es ist
//     ein reiner Platzhalter: <wort>, also Buchstaben (auch Umlaute), Ziffern, „-“ und „_“ bis zum „>“, ohne
//     Leerzeichen oder Attribute, und das Wort ist kein HTML-Element (script, img, a, iframe, svg, style, …).
//     Erlaubt bleiben damit  <id>-1.webp, <key>, <n>, <Nr>, <Zuständig>; gemeldet werden  <script>, </div>,
//     <img src=…>, <a href=…>, <!-- … -->, <https://…>.  „a < b“ (Leerzeichen nach <) ist erlaubt.
//   - nur im Bild-Modus: Schlüsselwörter, die nach Anweisungen an andere Agenten oder nach Sicherheitsthemen
//     aussehen (Claude, CSP, SECURITY, merge, Ruleset, Workflow, sw.js, Links, Passwort, Token, gate …).
//     Anweisungen in TASKS.md gelten nur, wenn @bolytv sie geschrieben bzw. bestätigt hat (AGENTS.md).
// Alles andere wird als Warnung ausgegeben. Dazu ein Abgleich: Jede Zahl in data/images.js braucht ihre
// Bilddateien; Männerbilder (IMAGES) stehen im Precache von sw.js, Frauenbilder (IMAGES_W) nicht
// (die App lädt sie nach, wenn das Modell „Frau“ gewählt ist).
//
// Rückgabe:
//   0 = keine Warnung
//   1 = Warnungen (bitte von Hand prüfen)
//   2 = Fehler beim Aufruf (ungültiger Verweis, Commit fehlt, git schlägt fehl)
//   3 = BLOCKIERT: nie mergen (gefährlicher Pfad, Code-Änderung in einem Bild-PR, kaputter Precache)

import { execFileSync } from 'node:child_process';

const MAX_BYTES = 100 * 1024;
const SIZE = 800;
const IMG_RE = /^img\/exercises\/(?:w\/)?[a-z0-9]+(?:-[a-z0-9]+)*-\d+\.webp$/;
const IMAGES_LINE = /^\s*'?[a-z0-9]+(?:-[a-z0-9]+)*'?\s*:\s*\d+\s*,?\s*$/;
const SW_IMG_LINE = /^\s*'\.\/img\/exercises\/(?:w\/)?[a-z0-9]+(?:-[a-z0-9]+)*-\d+\.webp',?\s*$/;
// Precache-Zeile in sw.js (nur ganze Zeilen; andere Strukturen im Service Worker bleiben unberührt)
const SW_PRECACHE = /^\s*'\.\/(img\/exercises\/[^']+)',?\s*$/gm;
const SW_VERSION_LINE = /^const VERSION = 'kb-coach-v\d+';\s*$/;
const FREE = new Set(['docs/BILD-PROMPTS.md', 'TASKS.md']);
// HTML-Elemente, die als <name> nie als Platzhalter durchgehen (Kleinschreibung).
const HTML_TAGS = new Set(('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas '
  + 'caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure '
  + 'footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li '
  + 'link main map mark math menu meta meter nav noembed noframes noscript object ol optgroup option output p param '
  + 'picture plaintext portal pre progress q rp rt ruby s samp script search section select slot small source span strong '
  + 'style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video wbr xmp '
  + 'marquee blink applet base basefont font center image isindex keygen listing nobr spacer').split(' '));
const PLACEHOLDER = /^<([A-Za-zÄÖÜäöüß][\wÄÖÜäöüß-]*)>/;
/** Liefert den Grund, wenn eine .md-Zeile HTML oder Liquid enthält, sonst null. */
function mdProblem(line) {
  if (line.includes('{{') || line.includes('{%')) return 'Liquid-Vorlage ({{ bzw. {%)';
  for (const m of line.matchAll(/<(?=[A-Za-zÄÖÜäöüß\/!?])/g)) {
    const ph = PLACEHOLDER.exec(line.slice(m.index));
    if (ph && !HTML_TAGS.has(ph[1].toLowerCase())) continue;
    return `HTML-Tag (${line.slice(m.index, m.index + 30)})`;
  }
  return null;
}
/** Pfade, die GitHub Pages bzw. Jekyll betreffen und in keinem Codex-PR vorkommen dürfen. */
const pagesPath = (file) => file === '.nojekyll' || file.split('/').some((p) => p.startsWith('_'));
/** Pfade, die in beiden Modi blockieren: Workflows, Domain, Git-Steuerdateien. Grund oder null. */
function hardPath(file) {
  if (pagesPath(file)) return 'GitHub Pages/Jekyll (.nojekyll, _config.yml, _layouts/, _includes/, „_“-Präfix)';
  if (file.startsWith('.github/')) return 'GitHub-Workflows bzw. -Einstellungen';
  if (file === 'CNAME') return 'Domain (CNAME)';
  if (/(^|\/)\.git(attributes|modules)$/.test(file)) return 'Git-Steuerdatei';
  if (file.startsWith('.well-known/')) return '.well-known';
  return null;
}
/** Dateien mit ausführbarem oder aktivem Inhalt (im Bild-Modus nie erlaubt, außer data/images.js und sw.js). */
const ACTIVE = /\.(m?js|cjs|html?|xhtml|svg|xml|css|json|webmanifest|wasm|ya?ml)$|(^|\/)manifest[^/]*$/i;
// Schlüsselwörter in Freitext (TASKS.md, docs/BILD-PROMPTS.md), die nur im Bild-Modus gemeldet werden:
// Anweisungen an andere Agenten, Sicherheitsthemen, Links.
const KEYWORDS = [
  [/claude/i, 'Claude'], [/\bcodex\b.*\b(merg|push)/i, 'Codex + merge/push'], [/\bcsp\b|content-security/i, 'CSP'],
  [/security/i, 'SECURITY'], [/merg(e|en|t)\b|gemergt/i, 'merge'], [/ruleset/i, 'Ruleset'], [/workflow|\.github|actions?\b/i, 'Workflow'],
  [/sw\.js|service.?worker/i, 'sw.js'], [/https?:\/\/|www\./i, 'Link'], [/passw(o|ö)rt|password/i, 'Passwort'],
  [/token|secret|api.?key/i, 'Token'], [/\bgate\b|gate[-.]/i, 'gate'], [/agents\.md/i, 'AGENTS.md'],
  [/\bgh (api|pr)\b|git push|curl |npm |node /i, 'Befehl'],
];
const keywordHits = (line) => KEYWORDS.filter(([re]) => re.test(line)).map(([, n]) => n);

const argv = process.argv.slice(2);
const CODE = argv[0] === '--code';
if (CODE) argv.shift();
const [base = 'origin/main', target = 'HEAD', ...rest] = argv;
if (rest.length) { console.error('Zu viele Argumente. Aufruf: node tools/check-codex-pr.mjs [--code] [basis] [ziel]'); process.exit(2); }
for (const ref of [base, target]) {
  if (ref.startsWith('-') || !/^[\w./~^@{}-]+$/.test(ref)) {
    console.error(`Ungültiger Git-Verweis: ${ref}`);
    process.exit(2);
  }
}

const git = (args, opts = {}) => execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const gitText = (args) => git(args, { encoding: 'utf8' });

const warnings = [];
const blocked = [];
const notes = [];
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);
const block = (file, msg) => blocked.push(`${file}: ${msg}`);

/** Breite und Höhe eines WebP aus dem Kopf (VP8, VP8L, VP8X), sonst null. */
function webpSize(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) return null;
    const b = buf.readUInt32LE(21);
    return { w: (b & 0x3fff) + 1, h: ((b >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    return { w: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), h: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)) };
  }
  return null;
}

function checkImage(file) {
  const before = warnings.length;
  if (!IMG_RE.test(file)) warn(file, 'Dateiname passt nicht zu img/exercises/<id>-<n>.webp bzw. img/exercises/w/<id>-<n>.webp');
  let buf;
  try { buf = git(['show', `${target}:${file}`]); } catch { return warn(file, 'Datei lässt sich nicht lesen'); }
  if (buf.length >= MAX_BYTES) warn(file, `zu groß: ${(buf.length / 1024).toFixed(1)} KB (erlaubt unter 100 KB)`);
  if (buf.length >= 8 && buf.readUInt32LE(4) + 8 !== buf.length) warn(file, 'RIFF-Größe passt nicht zur Dateigröße');
  const size = webpSize(buf);
  if (!size) return warn(file, 'kein gültiger RIFF/WEBP-Kopf');
  if (size.w !== SIZE || size.h !== SIZE) warn(file, `Format ${size.w} × ${size.h} px, erwartet ${SIZE} × ${SIZE}`);
  if (warnings.length === before) notes.push(`${file}: ${size.w} × ${size.h} px, ${(buf.length / 1024).toFixed(1)} KB`);
}

/** Hinzugefügte Zeilen (+) einer Datei. */
function addedLines(file) {
  const diff = gitText(['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', `${base}...${target}`, '--', file]);
  return diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++ ')).map((l) => l.slice(1));
}

/** Geänderte Zeilen (+ und −) einer Datei. */
function changedLines(file) {
  const diff = gitText(['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', `${base}...${target}`, '--', file]);
  return diff.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)).map((l) => l.slice(1));
}

function checkLines(file, ok, what) {
  for (const line of changedLines(file)) {
    if (line.trim() === '' || ok(line)) continue;
    block(file, `nicht erlaubte Änderung (${what}): ${line.trim().slice(0, 120)}`);
  }
}

let headSha;
let baseSha;
try {
  headSha = gitText(['rev-parse', '--verify', '--end-of-options', `${target}^{commit}`]).trim();
  baseSha = gitText(['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]).trim();
} catch {
  console.error(`${base} oder ${target} ist kein Commit. Vorher git fetch origin?`);
  process.exit(2);
}

let files;
try {
  // --raw liefert auch die Dateimodi (Symlink 120000, Submodul 160000)
  files = gitText(['diff', '--no-color', '--raw', '--no-renames', '--no-abbrev', `${base}...${target}`]).split('\n').filter(Boolean);
} catch (e) {
  console.error(`git diff ist fehlgeschlagen. Gibt es ${base} und ${target}? (${e.message.split('\n')[0]})`);
  process.exit(2);
}

let imagesChanged = false;
let versionChanged = false;
for (const row of files) {
  // :altmodus neumodus altsha neusha status\tpfad
  const [meta, file] = row.split('\t');
  const [, newMode, , , status] = meta.slice(1).split(' ');
  const hard = hardPath(file);
  if (hard) { block(file, `nie erlaubt: ${hard}`); continue; }
  if (newMode === '120000' || newMode === '160000') { block(file, newMode === '120000' ? 'Symlink' : 'Submodul'); continue; }
  if (CODE) {
    if (FREE.has(file) && !status.startsWith('D')) for (const line of addedLines(file)) {
      const why = mdProblem(line);
      if (why) warn(file, `${why}: ${line.trim().slice(0, 120)}`);
    }
    continue;
  }
  if (status.startsWith('D')) { (ACTIVE.test(file) ? block : warn)(file, 'Datei wird gelöscht'); continue; }
  if (!/^[AM]$/.test(status)) { block(file, `ungewöhnliche Änderung (${status})`); continue; }
  if (file.startsWith('img/exercises/') && file.endsWith('.webp')) { imagesChanged = true; checkImage(file); continue; }
  if (file === 'data/images.js') { checkLines(file, (l) => IMAGES_LINE.test(l), 'nur Zahlen-Zeilen erlaubt'); continue; }
  if (file === 'sw.js') {
    checkLines(file, (l) => SW_IMG_LINE.test(l) || SW_VERSION_LINE.test(l), 'nur Bildzeilen und VERSION erlaubt');
    versionChanged = changedLines(file).some((l) => SW_VERSION_LINE.test(l));
    continue;
  }
  if (FREE.has(file)) {
    const before = warnings.length;
    for (const line of addedLines(file)) {
      const why = mdProblem(line);
      if (why) warn(file, `${why}: ${line.trim().slice(0, 120)}`);
      const hits = keywordHits(line);
      if (hits.length) warn(file, `Freitext mit ${hits.join(', ')} – Anweisungen nur von @bolytv: ${line.trim().slice(0, 120)}`);
    }
    if (warnings.length === before) notes.push(`${file}: geändert (erlaubt)`);
    continue;
  }
  if (ACTIVE.test(file)) { block(file, 'Datei mit ausführbarem bzw. aktivem Inhalt – in einem Bild-PR nie erlaubt'); continue; }
  warn(file, 'liegt außerhalb des Bild-Bereichs – bitte von Hand prüfen');
}
if (!CODE && imagesChanged && !versionChanged) warnings.push('sw.js: Bilder geändert, aber VERSION nicht erhöht');

// Abgleich im Ziel-Stand: images.js ↔ Bilddateien ↔ Precache in sw.js
try {
  const imagesJs = gitText(['show', `${target}:data/images.js`]);
  const sw = gitText(['show', `${target}:sw.js`]);
  const tree = new Set(gitText(['ls-tree', '-r', '--name-only', target, '--', 'img/exercises']).split('\n').filter(Boolean));
  const counts = (text) => [...text.matchAll(/^\s*'?([a-z0-9]+(?:-[a-z0-9]+)*)'?\s*:\s*(\d+)\s*,?\s*$/gm)].map((m) => [m[1], Number(m[2])]);
  // Precache-Zeilen in sw.js: ganze Zeilen der Form  './img/exercises/<id>-<n>.webp',  in der Liste APP_FILES
  // (fehlt sie, im ganzen Service Worker). Andere Listen, z. B. für den Laufzeit-Cache, bleiben unberührt.
  const app = /APP_FILES\s*=\s*\[([\s\S]*?)\n\s*\];/.exec(sw);
  const precached = new Set([...(app ? app[1] : sw).matchAll(SW_PRECACHE)].map((m) => m[1]));
  // IMAGES (Mann) steht vor IMAGES_W (Frau)
  const cut = imagesJs.indexOf('export const IMAGES_W');
  const parts = [
    { list: counts(cut < 0 ? imagesJs : imagesJs.slice(0, cut)), dir: 'img/exercises/', name: 'IMAGES', precache: true },
    { list: cut < 0 ? [] : counts(imagesJs.slice(cut)), dir: 'img/exercises/w/', name: 'IMAGES_W', precache: false },
  ];
  const expected = new Set();
  const men = new Set();
  for (const { list, dir, name, precache } of parts) {
    for (const [id, n] of list) {
      for (let i = 1; i <= n; i++) {
        const f = `${dir}${id}-${i}.webp`;
        expected.add(f);
        if (precache) men.add(f);
        if (!tree.has(f)) warnings.push(`data/images.js: ${id} hat in ${name} ${n} Bilder, es fehlt ${f}`);
        if (precache && !precached.has(f)) warnings.push(`sw.js: ${f} fehlt im Precache`);
      }
    }
  }
  // Jede Precache-Zeile braucht ihre Datei und gehört zu IMAGES (Mann), sonst schlägt die Installation fehl
  for (const f of precached) {
    if (!IMG_RE.test(f) || !tree.has(f)) block('sw.js', `Precache-Eintrag ./${f} ohne passende Datei im Ziel-Stand`);
    else if (!men.has(f)) block('sw.js', `Precache-Eintrag ./${f} gehört nicht zu IMAGES (Frauenbilder lädt die App bei Bedarf)`);
  }
  if (!CODE) for (const f of tree) if (f.endsWith('.webp') && !expected.has(f)) warnings.push(`${f}: nicht in data/images.js eingetragen`);
} catch (e) {
  warnings.push(`Abgleich nicht möglich: ${e.message.split('\n')[0]}`);
}

console.log(`Prüfung ${target} gegen ${base}${CODE ? ' (Code-Modus: nur harte Regeln)' : ' (Bild-Modus)'}: ${files.length} geänderte Datei(en)`);
console.log(`  Geprüfter Head-SHA: ${headSha}  (${target})`);
console.log(`  Basis-SHA:          ${baseSha}  (${base})`);
for (const n of notes) console.log(`  ok       ${n}`);
for (const w of warnings) console.log(`  WARNUNG  ${w}`);
for (const b of blocked) console.log(`  BLOCKIERT ${b}`);
if (blocked.length) {
  console.log(`${blocked.length} blockierende(r) Befund(e)${warnings.length ? ` und ${warnings.length} Warnung(en)` : ''} – NIE MERGEN.`);
  process.exit(3);
}
console.log(warnings.length ? `${warnings.length} Warnung(en) – bitte von Hand prüfen.` : 'Keine Warnungen.');
process.exit(warnings.length ? 1 : 0);
