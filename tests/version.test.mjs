// Sichtbare Versionsnummer (js/version.js):  node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAJOR, BASE, versionLabel } from '../js/version.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const nn = Number(/const VERSION = 'boly-fit-v(\d+)'/.exec(sw)[1]);

test('Anzeige: MAJOR.(NN − BASE), ohne Nummer bzw. älter MAJOR.0', () => {
  assert.equal(versionLabel(BASE), `${MAJOR}.0`);
  assert.equal(versionLabel(BASE + 1), `${MAJOR}.1`);
  assert.equal(versionLabel(BASE + 12), `${MAJOR}.12`);
  assert.equal(versionLabel(null), `${MAJOR}.0`);
  assert.equal(versionLabel(BASE - 3), `${MAJOR}.0`);
});

test('BASE liegt nicht über der aktuellen VERSION in sw.js', () => {
  assert.ok(BASE <= nn, `BASE ${BASE} > boly-fit-v${nn}`);
});

test('js/version.js ist im Precache', () => {
  assert.match(sw, /'\.\/js\/version\.js',/);
});
