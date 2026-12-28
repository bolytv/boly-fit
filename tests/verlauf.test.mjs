// Regressionstests Verlauf: Zählregel, Volumen je Satz, Normalisierung alter und neuer Einträge.
// Ohne Abhängigkeiten: node --test tests/verlauf.test.mjs (Node 22+, aus dem Repo-Root)
import test from 'node:test';
import assert from 'node:assert/strict';

// Einfacher localStorage-Ersatz, bevor store.js geladen wird
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
globalThis.alert = () => {};

const store = await import('../js/store.js');
const stats = await import('../js/stats.js');
const cycle = await import('../js/cycle.js');

const iso = (d) => new Date(d).toISOString();
const base = (history) => ({ profile: { onboarded: true, days: [1, 3, 5] }, history });

test('Volumen: Gewichtswechsel mitten in der Übung (8 × 12 + 8 × 16 + 8 × 16 = 352 kg)', () => {
  const en = { ex: 'deadlift', weight: 16, sets: [8, 8, 8], setWeights: [12, 16, 16] };
  assert.equal(stats.entryVolume(en), 352);
});

test('Volumen: alte Einträge ohne Satzdaten rechnen wie bisher', () => {
  assert.equal(stats.entryVolume({ ex: 'deadlift', weight: 16, sets: [8, 8, 8] }), 384);
  assert.equal(stats.entryVolume({ ex: 'one-arm-row', weight: 12, sets: [8, 8], perSide: true }), 384);
  assert.equal(stats.entryVolume({ ex: 'deadlift', sets: [8] }), 0);
});

test('Volumen: Seitigkeit je Satz', () => {
  const en = { ex: 'deadlift', weight: 10, sets: [5, 5], perSide: true, setSides: [false, true] };
  assert.equal(stats.entryVolume(en), 50 + 100);
});

test('Volumen: Satzdaten mit falscher Länge werden ignoriert', () => {
  assert.equal(stats.entryVolume({ ex: 'deadlift', weight: 16, sets: [8, 8, 8], setWeights: [12] }), 384);
});

test('Zählregel: nur erbrachte Leistung im Haupttraining zählt', () => {
  assert.equal(stats.trained({ entries: [] }), false, 'alles übersprungen');
  assert.equal(stats.trained({ entries: [{ ex: 'halo', sets: [5], part: 'warm' }, { ex: 'cat-cow', seconds: 60, part: 'cool' }] }), false, 'nur Aufwärmen/Cool-down');
  assert.equal(stats.trained({ entries: [{ ex: 'pushup', sets: [0, 0, 0] }] }), false, 'nur 0 Wdh.');
  assert.equal(stats.trained({ entries: [{ ex: 'pushup', sets: [0, 1] }] }), true, 'ein Satz mit Wdh.');
  assert.equal(stats.trained({ entries: [{ ex: 'plank', seconds: 30 }] }), true, 'Zeitübung');
  assert.equal(stats.trained({ entries: [{ ex: 'swing', sets: [10], weight: 16 }] }), true, 'alter Eintrag ohne part');
  assert.equal(stats.trained({}), false);
});

test('Normalisierung: alte Einträge bleiben unverändert, gültige Satzdaten bleiben, ungültige fallen weg', () => {
  const old = { id: 'a', date: iso('2026-12-21T10:00:00Z'), workoutName: 'A', programId: 'grundlagen', volume: 384, entries: [{ ex: 'deadlift', weight: 16, sets: [8, 8, 8], rating: 'gut' }] };
  const neu = { id: 'b', date: iso('2026-12-22T10:00:00Z'), workoutName: 'B', programId: 'grundlagen', volume: 352, entries: [
    { ex: 'deadlift', weight: 16, sets: [8, 8, 8], setWeights: [12, 16, 16] },
    { ex: 'swing', weight: 16, sets: [10, 10], setWeights: [12, '<b>'] }, // ungültig
    { ex: 'swing', weight: 16, sets: [10, 10], setWeights: [12, 16, 20] }, // falsche Länge
    { ex: 'pushup', sets: [5, 5], level: 2, setLevels: [1, 2], setSides: [false, false] },
    { ex: 'pushup', sets: [5, 5], level: 2, setLevels: [1, 99], setSides: ['ja', false] }, // ungültig
  ] };
  assert.equal(store.replaceAll(base([neu, old])), true);
  const [b, a] = store.get().history;
  assert.deepEqual(a.entries[0], old.entries[0]);
  assert.equal(a.volume, 384);
  assert.deepEqual(b.entries[0].setWeights, [12, 16, 16]);
  assert.equal('setWeights' in b.entries[1], false);
  assert.equal('setWeights' in b.entries[2], false);
  assert.deepEqual(b.entries[3].setLevels, [1, 2]);
  assert.deepEqual(b.entries[3].setSides, [false, false]);
  assert.equal('setLevels' in b.entries[4], false);
  assert.equal('setSides' in b.entries[4], false);
  // Zurück zu JSON und wieder einlesen (Sicherung): gleicher Stand
  const json = JSON.parse(JSON.stringify(store.get()));
  store.replaceAll(json);
  assert.deepEqual(JSON.parse(JSON.stringify(store.get().history)), json.history);
});

test('Bestwerte: je Satz mit dem Gewicht dieses Satzes', () => {
  // 12 kg × 10, dann 16 kg × 6: Bestwert ist 16 kg × 6 (nicht 16 kg × 10)
  const h = [{ id: 'x', date: iso('2026-12-22T10:00:00Z'), programId: 'grundlagen', entries: [{ ex: 'deadlift', type: 'sets', weight: 16, sets: [10, 6], setWeights: [12, 16] }] }];
  const b = stats.bests(h).get('deadlift');
  assert.equal(b.weight, 16);
  assert.equal(b.top, 6);
  // alter Eintrag: wie bisher
  const o = stats.bests([{ id: 'y', date: iso('2026-12-22T10:00:00Z'), entries: [{ ex: 'deadlift', type: 'sets', weight: 16, sets: [10, 6] }] }]).get('deadlift');
  assert.equal(o.top, 10);
});

test('Wochenziel und Entlastung: Einträge ohne erbrachte Leistung zählen nicht', () => {
  const now = Date.parse('2026-12-23T12:00:00Z'); // Mittwoch
  const empty = { id: 'e', date: iso('2026-12-22T10:00:00Z'), programId: 'grundlagen', early: true, entries: [] };
  const warm = { id: 'w', date: iso('2026-12-21T10:00:00Z'), programId: 'grundlagen', early: true, entries: [{ ex: 'halo', sets: [5], part: 'warm' }] };
  store.replaceAll(base([empty, warm]));
  assert.equal(cycle.weekGoal(store.get(), now).done, 0);
  const real = { id: 'r', date: iso('2026-12-23T09:00:00Z'), programId: 'grundlagen', early: true, entries: [{ ex: 'swing', sets: [10], weight: 16 }] };
  store.replaceAll(base([real, empty, warm]));
  assert.equal(cycle.weekGoal(store.get(), now).done, 1, 'vorzeitig beendet mit Leistung zählt');
});

test('Zwischenstand: Satzdaten werden geprüft, ältere Stände ohne sets bleiben gültig', () => {
  const now = Date.now();
  const live = { v: 1, programId: 'grundlagen', wIndex: 0, week: 1, begun: new Date(now - 60000).toISOString(), elapsed: 60, i: 5, n: 40,
    done: { 3: 8, 4: 8 }, weights: { deadlift: 16 }, levels: {}, rampWeights: {}, pain: [], asked: [] };
  const a = store.normalizeLive(live, now);
  assert.ok(a);
  assert.deepEqual(a.sets, {});
  const b = store.normalizeLive({ ...live, sets: { 3: { w: 12, lv: null, ps: false }, 4: { w: 16, lv: null, ps: false, sec: 30 }, 7: { w: 16, lv: null, ps: false }, 5: { w: '<x>', lv: null, ps: false } } }, now);
  assert.deepEqual(b.sets, { 3: { w: 12, lv: null, ps: false }, 4: { w: 16, lv: null, ps: false, sec: 30 } });
});
