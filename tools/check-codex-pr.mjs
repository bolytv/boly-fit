#!/usr/bin/env node
// Prüfskript für Pull Requests (lokal und in .github/workflows/pr-check.yml, wird nicht mit der App
// ausgeliefert).
//
//   node tools/check-codex-pr.mjs [--code | --auto] [basis] [ziel]
//   z. B. git fetch origin && node tools/check-codex-pr.mjs origin/main origin/codex/bilder-p6
//
// Verglichen wird ziel mit dem gemeinsamen Stand von basis und ziel (git diff basis...ziel).
// Standard: basis = origin/main, ziel = HEAD. Ohne Abhängigkeiten, nur Node und git. Der Code des PRs wird nie
// ausgeführt: Das Skript liest nur Git-Objekte (git diff/show/ls-tree), immer mit --text und -z, damit weder
// NUL-Bytes („Binärdatei“) noch Sonderzeichen in Pfaden (Anführungszeichen, Escapes) eine Prüfung umgehen.
//
// Modi:
//   (ohne)   Bild-Modus, streng. Für codex/…-Branches und Fork-PRs.
//   --code   Code-Modus. Für Pull Requests von Claude Code, die Code ändern dürfen.
//   --auto   Bild-Modus, wenn der PR nur den Bild-Bereich berührt (img/exercises/…, data/images.js, sw.js,
//            TASKS.md, docs/BILD-PROMPTS.md) und mindestens ein Bild bzw. data/images.js ändert; sonst Code-Modus.
//
// Bild-Modus. Erlaubt sind nur:
//   - img/exercises/<id>-<n>.webp    Mann, neu oder geändert: RIFF/WEBP-Kopf, 800 × 800 px, kleiner als 100 KB
//   - img/exercises/w/<id>-<n>.webp  Frau, gleiche Prüfung
//   - data/images.js                 nur Zeilen der Form  'id': 2,  (in IMAGES bzw. IMAGES_W)
//   - sw.js                          nur Bildzeilen  './img/exercises/<id>-<n>.webp',  und die Zeile mit VERSION
//   - docs/BILD-PROMPTS.md, TASKS.md  hinzugefügte Zeilen ohne HTML-Tags und ohne Liquid ({{ … }}, {% … %})
//
// Code-Modus: Nur die harten Regeln unten, der Precache-Abgleich und die HTML-/Liquid-Prüfung der .md-Dateien.
// Dazu eine deutliche SICHERHEITS-Warnung, wenn sicherheitsrelevante Dateien geändert werden (AGENTS.md,
// SECURITY.md, die CSP-Zeile in .html-Dateien, js/gate*.js, js/backup.js, sw.js außer VERSION- und
// Precache-Zeilen). Code-Änderungen selbst prüft dort der Mensch im Review.
//
// BLOCKIERT (Rückgabe 3, „nie mergen“) – in beiden Modi:
//   - Pfade mit anderen Zeichen als A–Z a–z 0–9 . _ / - (Umlaute, Leerzeichen, Steuerzeichen …)
//   - .nojekyll ändern oder löschen, _config.yml, _layouts/, _includes/ und jeder Pfad mit „_“ am Anfang eines
//     Namens (GitHub Pages würde sie ausliefern bzw. Jekyll wieder einschalten)
//   - .github/… (Workflows, Einstellungen), CNAME (Domain), .gitattributes, .gitmodules, .well-known/…,
//     jeweils ohne Rücksicht auf Groß-/Kleinschreibung (.GitHub/, cname …)
//   - dieses Prüfskript (tools/check-codex-pr.mjs): Die Prüfung soll sich nie unbemerkt selbst ändern. Solche PRs
//     gibt der Inhaber bewusst frei (SECURITY.md, „PR-Prüfung“).
//   - Pfade, die sich nur in Groß-/Kleinschreibung von einem anderen Pfad unterscheiden (z. B. SW.JS neben sw.js)
//   - Symlinks und Submodule
//   - NUL-Bytes in Textdateien (alles außer .webp/.png/.jpg/.ico/.mp3/.woff2) und Dateien, die git als binär
//     meldet, ohne eine dieser Endungen zu haben; .webp ohne RIFF/WEBP-Kopf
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
// Irgendeine Zeile der Precache-Liste (APP_FILES), z. B.  './js/app.js',  – im Code-Modus ohne Sicherheitswarnung
const SW_ANY_PRECACHE_LINE = /^\s*'\.\/[A-Za-z0-9._/-]*',?\s*$/;
const SW_VERSION_LINE = /^const VERSION = 'boly-fit-v\d+';\s*$/;
// Im Code-Modus gilt auch die alte Schreibweise (bis v69: kb-coach-v…) als VERSION-Zeile
const SW_VERSION_ANY = /^const VERSION = '(?:boly-fit|kb-coach)-v\d+';\s*$/;
const FREE = new Set(['docs/BILD-PROMPTS.md', 'TASKS.md']);
// Pfade: nur diese Zeichen (sonst Anführungszeichen/Escapes in der git-Ausgabe, Verwechslungen, Unicode-Tricks)
const SAFE_PATH = /^[A-Za-z0-9._/-]+$/;
// Dateien, die binär sein dürfen (NUL-Bytes). Alles andere ist Text und darf kein NUL-Byte enthalten.
const BINARY_EXT = /\.(webp|png|jpe?g|ico|mp3|woff2)$/;
const SELF = 'tools/check-codex-pr.mjs';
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
/** Pfade, die in beiden Modi blockieren. Groß-/Kleinschreibung zählt nicht (.GitHub/, cname). Grund oder null. */
function hardPath(file) {
  const f = file.toLowerCase();
  if (pagesPath(f)) return 'GitHub Pages/Jekyll (.nojekyll, _config.yml, _layouts/, _includes/, „_“-Präfix)';
  if (f.startsWith('.github/')) return 'GitHub-Workflows bzw. -Einstellungen';
  if (f === 'cname') return 'Domain (CNAME)';
  if (/(^|\/)\.git(attributes|modules)$/.test(f)) return 'Git-Steuerdatei';
  if (f.startsWith('.well-known/')) return '.well-known';
  if (f === SELF.toLowerCase()) return 'Prüfskript (ändert die Prüfung selbst – nur nach bewusster Freigabe durch @bolytv)';
  if (!SAFE_PATH.test(file)) return 'Pfad mit Sonderzeichen (erlaubt: A–Z a–z 0–9 . _ / -)';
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
let MODE = 'bild';
if (argv[0] === '--code' || argv[0] === '--auto') MODE = argv.shift().slice(2);
const [base = 'origin/main', target = 'HEAD', ...rest] = argv;
if (rest.length) { console.error('Zu viele Argumente. Aufruf: node tools/check-codex-pr.mjs [--code | --auto] [basis] [ziel]'); process.exit(2); }
for (const ref of [base, target]) {
  if (ref.startsWith('-') || !/^[\w./~^@{}-]+$/.test(ref)) {
    console.error(`Ungültiger Git-Verweis: ${ref}`);
    process.exit(2);
  }
}

const git = (args, opts = {}) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const gitText = (args) => git(args, { encoding: 'utf8' });
/** Ausgabe mit -z an NUL-Bytes trennen (Pfade kommen dann unverändert, ohne Anführungszeichen). */
const gitZ = (args) => gitText(args).split('\0');

const warnings = [];
const blocked = [];
const notes = [];
const security = [];
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);
const block = (file, msg) => blocked.push(`${file}: ${msg}`);
const secWarn = (file, msg) => security.push(`${file}: ${msg}`);
/** Inhalt einer Datei im Ziel-Stand (rohe Bytes) oder null. */
const blob = (file) => { try { return git(['show', '--text', `${target}:${file}`]); } catch { return null; } };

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
  const buf = blob(file);
  if (!buf) return warn(file, 'Datei lässt sich nicht lesen');
  if (buf.length >= MAX_BYTES) warn(file, `zu groß: ${(buf.length / 1024).toFixed(1)} KB (erlaubt unter 100 KB)`);
  if (buf.length >= 8 && buf.readUInt32LE(4) + 8 !== buf.length) warn(file, 'RIFF-Größe passt nicht zur Dateigröße');
  const size = webpSize(buf);
  if (!size) return warn(file, 'kein gültiger RIFF/WEBP-Kopf');
  if (size.w !== SIZE || size.h !== SIZE) warn(file, `Format ${size.w} × ${size.h} px, erwartet ${SIZE} × ${SIZE}`);
  if (warnings.length === before) notes.push(`${file}: ${size.w} × ${size.h} px, ${(buf.length / 1024).toFixed(1)} KB`);
}

/** Diff einer Datei als Text (--text: auch wenn git sie wegen NUL-Bytes für binär hält). */
const fileDiff = (file) => gitText(['diff', '--text', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', `${base}...${target}`, '--', file]);

/** Hinzugefügte Zeilen (+) einer Datei. */
function addedLines(file) {
  return fileDiff(file).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++ ')).map((l) => l.slice(1));
}

/** Geänderte Zeilen (+ und −) einer Datei. */
function changedLines(file) {
  return fileDiff(file).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)).map((l) => l.slice(1));
}

function checkLines(file, ok, what) {
  for (const line of changedLines(file)) {
    if (line.trim() === '' || ok(line)) continue;
    block(file, `nicht erlaubte Änderung (${what}): ${line.trim().slice(0, 120)}`);
  }
}

/** Sicherheitsrelevante Dateien im Code-Modus: deutliche Warnung (Rückgabe 1), Review durch @bolytv. */
function securityCheck(file, status) {
  if (file === 'AGENTS.md' || file === 'SECURITY.md') return secWarn(file, 'Regeln für Agenten bzw. Sicherheitskonzept geändert');
  if (/^js\/gate[^/]*\.js$/.test(file)) return secWarn(file, 'Passwort-Sperre geändert');
  if (file === 'js/backup.js') return secWarn(file, 'verschlüsselte Sicherung geändert');
  if (status.startsWith('D')) return;
  if (/\.html?$/i.test(file)) {
    const csp = changedLines(file).filter((l) => /content-security-policy|http-equiv/i.test(l));
    if (csp.length) secWarn(file, `CSP-Zeile geändert: ${csp[0].trim().slice(0, 120)}`);
    return;
  }
  if (file === 'sw.js') {
    const other = changedLines(file).filter((l) => l.trim() !== '' && !SW_VERSION_ANY.test(l) && !SW_ANY_PRECACHE_LINE.test(l));
    if (other.length) secWarn(file, `Logik des Service Workers geändert (${other.length} Zeile(n) außer VERSION/Precache), z. B.: ${other[0].trim().slice(0, 100)}`);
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

let raw;
let numstat;
let treeAll;
try {
  // --raw liefert auch die Dateimodi (Symlink 120000, Submodul 160000). -z: Pfade unverändert, NUL-getrennt.
  raw = gitZ(['diff', '--no-color', '--raw', '-z', '--no-renames', '--no-abbrev', `${base}...${target}`]);
  // --numstat meldet „-“ für Dateien, die git als binär ansieht
  numstat = gitZ(['diff', '--no-color', '--numstat', '-z', '--no-renames', `${base}...${target}`]);
  treeAll = gitZ(['ls-tree', '-r', '-z', '--name-only', target]).filter(Boolean);
} catch (e) {
  console.error(`git diff ist fehlgeschlagen. Gibt es ${base} und ${target}? (${e.message.split('\n')[0]})`);
  process.exit(2);
}

// :altmodus neumodus altsha neusha status \0 pfad \0
const files = [];
for (let i = 0; i + 1 < raw.length; i += 2) {
  if (!raw[i].startsWith(':')) { console.error(`Unerwartete Ausgabe von git diff --raw: ${raw[i].slice(0, 80)}`); process.exit(2); }
  const [, newMode, , , status] = raw[i].slice(1).split(' ');
  files.push({ file: raw[i + 1], newMode, status });
}
const binary = new Set(numstat.filter((r) => r.startsWith('-\t-\t')).map((r) => r.slice(4)));
// Pfade, die sich nur in Groß-/Kleinschreibung unterscheiden (auf macOS/Windows dieselbe Datei)
const byLower = new Map();
for (const f of treeAll) byLower.set(f.toLowerCase(), [...(byLower.get(f.toLowerCase()) || []), f]);

// --auto: Bild-Modus, wenn nur der Bild-Bereich berührt wird und mindestens ein Bild bzw. data/images.js dabei ist
const IMAGE_AREA = (f) => f.startsWith('img/exercises/') || f === 'data/images.js' || f === 'sw.js' || FREE.has(f);
if (MODE === 'auto') {
  const onlyImages = files.length > 0 && files.every(({ file }) => IMAGE_AREA(file))
    && files.some(({ file }) => file.startsWith('img/exercises/') || file === 'data/images.js');
  MODE = onlyImages ? 'bild' : 'code';
  notes.push(`Modus automatisch: ${onlyImages ? 'Bild-Modus (nur Bild-Bereich geändert)' : 'Code-Modus (Änderungen außerhalb des Bild-Bereichs)'}`);
}
const CODE = MODE === 'code';

let imagesChanged = false;
let versionChanged = false;
for (const { file, newMode, status } of files) {
  const hard = hardPath(file);
  if (hard) { block(file, `nie erlaubt: ${hard}`); continue; }
  if (newMode === '120000' || newMode === '160000') { block(file, newMode === '120000' ? 'Symlink' : 'Submodul'); continue; }
  const deleted = status.startsWith('D');
  if (!deleted) {
    const same = (byLower.get(file.toLowerCase()) || []).filter((f) => f !== file);
    if (same.length) { block(file, `unterscheidet sich nur in Groß-/Kleinschreibung von ${same.join(', ')}`); continue; }
    const isBinaryExt = BINARY_EXT.test(file);
    const buf = blob(file);
    if (!buf) { block(file, 'Datei lässt sich nicht lesen'); continue; }
    if (!isBinaryExt && buf.includes(0)) { block(file, 'Textdatei mit NUL-Byte (git hielte sie für binär, der Diff wäre unsichtbar)'); continue; }
    if (!isBinaryExt && binary.has(file)) { block(file, 'git meldet die Datei als binär, die Endung ist aber keine Bild-/Ton-/Schriftdatei'); continue; }
    if (file.endsWith('.webp') && (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP')) {
      block(file, 'kein RIFF/WEBP-Kopf'); continue;
    }
  }
  if (CODE) {
    securityCheck(file, status);
    if (FREE.has(file) && !deleted) for (const line of addedLines(file)) {
      const why = mdProblem(line);
      if (why) warn(file, `${why}: ${line.trim().slice(0, 120)}`);
    }
    continue;
  }
  if (deleted) { (ACTIVE.test(file) ? block : warn)(file, 'Datei wird gelöscht'); continue; }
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
  const imagesJs = gitText(['show', '--text', `${target}:data/images.js`]);
  const sw = gitText(['show', '--text', `${target}:sw.js`]);
  const tree = new Set(treeAll.filter((f) => f.startsWith('img/exercises/')));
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

const label = CODE ? ' (Code-Modus: harte Regeln und Sicherheitsdateien)' : ' (Bild-Modus)';
console.log(`Prüfung ${target} gegen ${base}${label}: ${files.length} geänderte Datei(en)`);
console.log(`  Geprüfter Head-SHA: ${headSha}  (${target})`);
console.log(`  Basis-SHA:          ${baseSha}  (${base})`);
for (const n of notes) console.log(`  ok       ${n}`);
for (const w of warnings) console.log(`  WARNUNG  ${w}`);
for (const w of security) console.log(`  WARNUNG SICHERHEIT  ${w}  → genau prüfen, Freigabe nur durch @bolytv`);
for (const b of blocked) console.log(`  BLOCKIERT ${b}`);
const nWarn = warnings.length + security.length;
if (blocked.length) {
  console.log(`${blocked.length} blockierende(r) Befund(e)${nWarn ? ` und ${nWarn} Warnung(en)` : ''} – NIE MERGEN.`);
  process.exit(3);
}
console.log(nWarn ? `${nWarn} Warnung(en)${security.length ? `, davon ${security.length} zu sicherheitsrelevanten Dateien` : ''} – bitte von Hand prüfen.` : 'Keine Warnungen.');
process.exit(nWarn ? 1 : 0);
