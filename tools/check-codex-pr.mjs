#!/usr/bin/env node
// Prüfskript für Bild-Pull-Requests von Codex (lokal ausführen, wird nicht mit der App ausgeliefert).
//
//   node tools/check-codex-pr.mjs [basis] [ziel]
//   z. B. git fetch origin && node tools/check-codex-pr.mjs origin/main origin/codex/bilder-p6
//
// Verglichen wird ziel mit dem gemeinsamen Stand von basis und ziel (git diff basis...ziel).
// Standard: basis = origin/main, ziel = HEAD. Ohne Abhängigkeiten, nur Node und git.
//
// Erlaubt sind nur:
//   - img/exercises/<id>-<n>.webp    Mann, neu oder geändert: RIFF/WEBP-Kopf, 800 × 800 px, kleiner als 100 KB
//   - img/exercises/w/<id>-<n>.webp  Frau, gleiche Prüfung
//   - data/images.js                 nur Zeilen der Form  'id': 2,  (in IMAGES bzw. IMAGES_W)
//   - sw.js                          nur Bildzeilen  './img/exercises/<id>-<n>.webp',  und die Zeile mit VERSION
//   - docs/BILD-PROMPTS.md, TASKS.md
// Alles andere wird als Warnung ausgegeben. Dazu ein Abgleich: Jede Zahl in data/images.js braucht ihre
// Bilddateien; Männerbilder (IMAGES) stehen im Precache von sw.js, Frauenbilder (IMAGES_W) nicht
// (die App lädt sie nach, wenn das Modell „Frau“ gewählt ist).
//
// Rückgabe: 0 = keine Warnung, 1 = Warnungen (bitte von Hand prüfen), 2 = Fehler beim Aufruf.

import { execFileSync } from 'node:child_process';

const MAX_BYTES = 100 * 1024;
const SIZE = 800;
const IMG_RE = /^img\/exercises\/(?:w\/)?[a-z0-9]+(?:-[a-z0-9]+)*-\d+\.webp$/;
const IMAGES_LINE = /^\s*'?[a-z0-9]+(?:-[a-z0-9]+)*'?\s*:\s*\d+\s*,?\s*$/;
const SW_IMG_LINE = /^\s*'\.\/img\/exercises\/[a-z0-9]+(?:-[a-z0-9]+)*-\d+\.webp',?\s*$/;
const SW_VERSION_LINE = /^const VERSION = 'kb-coach-v\d+';\s*$/;
const FREE = new Set(['docs/BILD-PROMPTS.md', 'TASKS.md']);

const [base = 'origin/main', target = 'HEAD'] = process.argv.slice(2);
for (const ref of [base, target]) {
  if (ref.startsWith('-') || !/^[\w./~^@{}-]+$/.test(ref)) {
    console.error(`Ungültiger Git-Verweis: ${ref}`);
    process.exit(2);
  }
}

const git = (args, opts = {}) => execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const gitText = (args) => git(args, { encoding: 'utf8' });

const warnings = [];
const notes = [];
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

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

/** Geänderte Zeilen (+ und −) einer Datei. */
function changedLines(file) {
  const diff = gitText(['diff', '--no-color', '--no-ext-diff', '-U0', `${base}...${target}`, '--', file]);
  return diff.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)).map((l) => l.slice(1));
}

function checkLines(file, ok, what) {
  for (const line of changedLines(file)) {
    if (line.trim() === '' || ok(line)) continue;
    warn(file, `nicht erlaubte Änderung (${what}): ${line.trim().slice(0, 120)}`);
  }
}

let files;
try {
  files = gitText(['diff', '--no-color', '--name-status', '--no-renames', `${base}...${target}`]).split('\n').filter(Boolean);
} catch (e) {
  console.error(`git diff ist fehlgeschlagen. Gibt es ${base} und ${target}? (${e.message.split('\n')[0]})`);
  process.exit(2);
}

let imagesChanged = false;
let versionChanged = false;
for (const row of files) {
  const [status, file] = row.split('\t');
  if (status.startsWith('D')) { warn(file, 'Datei wird gelöscht'); continue; }
  if (!/^[AM]$/.test(status)) { warn(file, `ungewöhnliche Änderung (${status})`); continue; }
  if (file.startsWith('img/exercises/') && file.endsWith('.webp')) { imagesChanged = true; checkImage(file); continue; }
  if (file === 'data/images.js') { checkLines(file, (l) => IMAGES_LINE.test(l), 'nur Zahlen-Zeilen erlaubt'); continue; }
  if (file === 'sw.js') {
    checkLines(file, (l) => SW_IMG_LINE.test(l) || SW_VERSION_LINE.test(l), 'nur Bildzeilen und VERSION erlaubt');
    versionChanged = changedLines(file).some((l) => SW_VERSION_LINE.test(l));
    continue;
  }
  if (FREE.has(file)) { notes.push(`${file}: geändert (erlaubt)`); continue; }
  warn(file, 'liegt außerhalb des Bild-Bereichs – bitte von Hand prüfen');
}
if (imagesChanged && !versionChanged) warnings.push('sw.js: Bilder geändert, aber VERSION nicht erhöht');

// Abgleich im Ziel-Stand: images.js ↔ Bilddateien ↔ Precache in sw.js
try {
  const imagesJs = gitText(['show', `${target}:data/images.js`]);
  const sw = gitText(['show', `${target}:sw.js`]);
  const tree = new Set(gitText(['ls-tree', '-r', '--name-only', target, '--', 'img/exercises']).split('\n').filter(Boolean));
  const counts = (text) => [...text.matchAll(/^\s*'?([a-z0-9]+(?:-[a-z0-9]+)*)'?\s*:\s*(\d+)\s*,?\s*$/gm)].map((m) => [m[1], Number(m[2])]);
  // IMAGES (Mann) steht vor IMAGES_W (Frau)
  const cut = imagesJs.indexOf('export const IMAGES_W');
  const parts = [
    { list: counts(cut < 0 ? imagesJs : imagesJs.slice(0, cut)), dir: 'img/exercises/', name: 'IMAGES', precache: true },
    { list: cut < 0 ? [] : counts(imagesJs.slice(cut)), dir: 'img/exercises/w/', name: 'IMAGES_W', precache: false },
  ];
  const expected = new Set();
  for (const { list, dir, name, precache } of parts) {
    for (const [id, n] of list) {
      for (let i = 1; i <= n; i++) {
        const f = `${dir}${id}-${i}.webp`;
        expected.add(f);
        if (!tree.has(f)) warnings.push(`data/images.js: ${id} hat in ${name} ${n} Bilder, es fehlt ${f}`);
        const cached = sw.includes(`'./${f}'`);
        if (precache && !cached) warnings.push(`sw.js: ${f} fehlt im Precache`);
        if (!precache && cached) warnings.push(`sw.js: ${f} gehört nicht in den Precache (Frauenbilder lädt die App bei Bedarf)`);
      }
    }
  }
  for (const f of tree) if (f.endsWith('.webp') && !expected.has(f)) warnings.push(`${f}: nicht in data/images.js eingetragen`);
} catch (e) {
  warnings.push(`Abgleich nicht möglich: ${e.message.split('\n')[0]}`);
}

console.log(`Prüfung ${target} gegen ${base}: ${files.length} geänderte Datei(en)`);
for (const n of notes) console.log(`  ok       ${n}`);
for (const w of warnings) console.log(`  WARNUNG  ${w}`);
console.log(warnings.length ? `${warnings.length} Warnung(en) – bitte von Hand prüfen.` : 'Keine Warnungen.');
process.exit(warnings.length ? 1 : 0);
