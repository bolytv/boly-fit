// Regressionstest „Start ohne Kettlebell“ (ohne Abhängigkeiten): node tests/ohne-kettlebell.test.mjs
// Prüft: leere Kettlebell-Liste bleibt leer (auch über Sicherung/Import), alte Stände bleiben unverändert,
// Startgewichte, Zwischenstufen und Mobilität ohne Kettlebell.
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const store = await import('../js/store.js');
const { forWeek, rampFor, warmupSet, weightFor } = await import('../js/workout.js');
const { PROGRAM } = await import('../data/programs.js');
const { get, update, replaceAll, bells, hasBells, exState, defaultWeight } = store;

let n = 0;
const test = (name, fn) => { fn(); n++; console.log(`ok – ${name}`); };
const base = (profile) => ({ version: 1, profile: { onboarded: true, days: [1, 3, 5], ...profile }, activeProgram: 'koerpergewicht', ex: {}, history: [], progress: {} });

test('neuer Stand: Standard 12 und 16 kg (nur als Vorschlag in der Einrichtung)', () => {
  assert.deepEqual(bells(), [12, 16]);
});

test('leere Liste bleibt leer (Speichern, Laden, Import)', () => {
  replaceAll(base({ bells: [] }));
  assert.deepEqual(bells(), []);
  assert.equal(hasBells(), false);
  // erneut normalisieren wie beim nächsten Start bzw. Import einer Sicherung
  replaceAll(JSON.parse(JSON.stringify(get())));
  assert.deepEqual(get().profile.bells, []);
});

test('alter Stand mit [12, 16] bleibt unverändert', () => {
  replaceAll(base({ bells: [16, 12] }));
  assert.deepEqual(bells(), [12, 16]);
  assert.deepEqual(get().profile.bells, [16, 12]);
});

test('fehlendes Feld, kein Array oder nur ungültige Einträge: wie bisher Standardwerte', () => {
  for (const b of [undefined, null, 'x', 7, {}, ['a', -4, 0, 500], [null]]) {
    const p = base({});
    if (b !== undefined) p.profile.bells = b;
    replaceAll(p);
    assert.deepEqual(bells(), [12, 16], JSON.stringify(b));
  }
  replaceAll(base({ bells: [8, 'x', 8, 24] }));
  assert.deepEqual(bells(), [8, 24]);
});

test('ohne Kettlebell: Startgewicht 0, keine Zwischenstufe, kein Aufwärmsatz mit Gewicht', () => {
  replaceAll(base({ bells: [] }));
  assert.equal(defaultWeight('swing'), 0);
  assert.equal(exState('swing').weight, 0);
  const s = exState('goblet-squat');
  s.ramp = { to: 16, stage: 1 };
  assert.equal(exState('goblet-squat').ramp, undefined);
  assert.equal(rampFor({ type: 'sets', ex: 'goblet-squat', sets: 3, reps: [5, 10] }, 3), null);
  assert.equal(weightFor({ type: 'timed', ex: 'halo', light: true }), 0);
});

test('Kettlebells nachträglich eingetragen: Startgewicht der Übung, nicht die leichteste', () => {
  replaceAll(base({ bells: [] }));
  exState('swing'); exState('suitcase-carry'); exState('windmill');
  update((st) => (st.profile.bells = [12, 16, 20]));
  assert.equal(exState('swing').weight, defaultWeight('swing'));
  assert.equal(exState('swing').weight, 16);
  assert.equal(exState('suitcase-carry').weight, 20);
  assert.equal(exState('windmill').weight, 0); // bodyweightStart: bewusst ohne Kettlebell
  // bisherige Gewichte bleiben, entfernte Kettlebell → nächstliegende
  update((st) => (st.ex.swing.weight = 20, st.profile.bells = [12, 16]));
  assert.equal(exState('swing').weight, 16);
});

test('Mobilität ohne Kettlebell: Koffer-Tragen entfällt, mit Kettlebell bleibt es', () => {
  const w = PROGRAM.mobilitaet.workouts[0];
  replaceAll(base({ bells: [] }));
  const without = forWeek(w, 1).blocks.map((b) => b.ex);
  assert.ok(!without.includes('suitcase-carry'));
  assert.ok(without.includes('halo') && without.includes('windmill'));
  replaceAll(base({ bells: [12] }));
  assert.ok(forWeek(w, 1).blocks.some((b) => b.ex === 'suitcase-carry'));
});

test('Körpergewicht und Pilates nutzen kein Standard-Aufwärmen mit Kettlebell', () => {
  replaceAll(base({ bells: [] }));
  const kbWarm = new Set(['halo', 'around-the-world', 'goblet-squat', 'deadlift']);
  for (const pid of ['koerpergewicht', 'pilates']) {
    for (const w of PROGRAM[pid].workouts) {
      for (const b of w.blocks) {
        if (b.type === 'warmup' || b.type === 'cooldown') assert.ok(b.list, `${pid}/${w.id}: eigene Liste`);
        if (b.type === 'warmup') assert.ok(!b.list.some((x) => kbWarm.has(x.ex)), `${pid}/${w.id}`);
      }
      const ws = warmupSet(forWeek(w, 1));
      assert.ok(!ws || !ws.weight, `${pid}/${w.id}: Aufwärmsatz ohne Gewicht`);
    }
  }
});

test('Kettlebell-Pläne sind markiert, Mobilität geht ohne', () => {
  const kb = Object.values(PROGRAM).filter((p) => !p.bw && !p.kbOptional).map((p) => p.id).sort();
  assert.deepEqual(kb, ['aufbau', 'grundlagen', 'kondition', 'kraft']);
});

console.log(`${n} Tests bestanden`);
