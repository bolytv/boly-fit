// Regressionstests für das Zusammenspiel der Korrekturen (Seiten/Leiter, Verlauf, Texte/Dauer,
// ohne Kettlebell, Sicherheit). Ohne Abhängigkeiten: node --test tests/integration.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const W = await import('../js/workout.js');
const S = await import('../js/store.js');
const stats = await import('../js/stats.js');
const { deloadOffer } = await import('../js/cycle.js');
const { PROGRAMS } = await import('../data/programs.js');

const kgC = PROGRAMS.find((x) => x.id === 'koerpergewicht').workouts.find((w) => w.id === 'c');
const pushLadder = kgC.blocks.find((b) => b.type === 'ladder' && b.ex === 'pushup');

/** Leiter-Ergebnis in der Form von collectResults nach beiden Korrekturen: Ziel je Sprosse und Satzdaten. */
function ladderResult(doneOf) {
  const rs = W.buildSteps(kgC).steps.filter((s) => s.kind === 'work' && s.ladder && s.ex === 'pushup');
  const lv = W.levelOf('pushup');
  return {
    block: pushLadder, ex: 'pushup', weight: 0, level: lv, perSide: false, target: W.targetFor(pushLadder), rating: 'gut', incomplete: false,
    done: rs.map((s, i) => doneOf(s.reps, i)), targets: rs.map((s) => s.reps),
    setWeights: rs.map(() => 0), setLevels: rs.map(() => lv), setSides: rs.map(() => false),
  };
}

test('Leiter mit Satzdaten: 0 Wdh. auf allen Sprossen → keine Steigerung, zählt nicht als Training', () => {
  S.resetAll();
  S.get().profile.bells = [];
  const r = ladderResult(() => 0);
  const [sg] = W.suggestions([r]);
  assert.equal(sg.next.value, sg.cur.value, sg.text);
  assert.equal(stats.trained({ entries: [{ ex: 'pushup', sets: r.done }] }), false);
  const hit = W.suggestions([ladderResult((reps) => reps)])[0];
  assert.equal(hit.next.value, hit.cur.value + 1, hit.text);
});

test('Gewichtswechsel: Volumen je Satz, Steigerung vom Gewicht des letzten Satzes aus', () => {
  S.resetAll();
  S.get().profile.bells = [12, 16, 20];
  const block = { type: 'sets', ex: 'deadlift', sets: 3, reps: [8, 12] };
  const t = W.targetFor(block);
  const r = { block, ex: 'deadlift', weight: 16, target: t, done: [t, t, t], targets: [t, t, t], rating: 'gut', incomplete: false,
    setWeights: [12, 16, 16], setLevels: [null, null, null], setSides: [false, false, false] };
  assert.equal(stats.entryVolume({ ex: 'deadlift', weight: 16, sets: [8, 8, 8], setWeights: [12, 16, 16] }), 352);
  const [sg] = W.suggestions([r]);
  assert.equal(sg.cur.weight, 16);
});

test('Entlastungswoche zählt nur Wochen mit gezählten Trainings (trained)', () => {
  const NOW = Date.parse('2026-12-23T12:00:00');
  const monday = (k) => { const d = new Date(NOW); d.setHours(10, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * k); return d.toISOString(); };
  const h = (k, sets) => ({ date: monday(k), programId: 'grundlagen', entries: [{ ex: 'swing', sets, rating: 'gut' }] });
  const st = { activeProgram: 'grundlagen', deload: { since: '', until: '', snooze: '' }, history: [1, 2, 3, 4, 5].map((k) => h(k, [10])) };
  assert.deepEqual(deloadOffer(st, NOW), { reason: 'weeks', weeks: 5 });
  st.history[2] = h(3, []); // Woche 3 alles übersprungen
  assert.equal(deloadOffer(st, NOW), null);
});

test('Alle Daten löschen entfernt auch einen Zwischenstand mit Satzdaten', () => {
  S.resetAll();
  const live = { v: 1, programId: 'grundlagen', wIndex: 0, week: 1, begun: new Date().toISOString(), i: 3, n: 20, done: { 2: 8 }, sets: { 2: { w: 12, lv: null, ps: false } } };
  S.saveLive(live);
  assert.ok(S.loadLive()?.sets?.[2]);
  S.resetAll();
  assert.equal(S.loadLive(), null);
  assert.equal(localStorage.getItem('kettlebell-coach-live'), null);
});
