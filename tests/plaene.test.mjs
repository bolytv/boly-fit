// Bessere Pläne: Kraft ausbalanciert, Tragen und Halten steigern über die Zeit, Tabata gedeckelt,
// Entlastung im Körpergewicht-Plan wirkt, Empfehlung nach Planende ohne Schleife. Ohne Abhängigkeiten.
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
const { EX } = await import('../data/exercises.js');
const { PROGRAM } = await import('../data/programs.js');

const state = (profile = {}, ex = {}, extra = {}) => ({ version: 1, profile: { onboarded: true, bells: [12, 16, 20, 24], days: [1, 3, 5], ...profile }, ex, history: [], progress: {}, ...extra });

// Bewegungsmuster der Kettlebell-Übungen im Kraft-Plan
const PATTERN = {
  clean: 'huefte', swing: 'huefte', deadlift: 'huefte', 'single-leg-deadlift': 'huefte', 'kickstand-deadlift': 'huefte',
  'front-squat': 'knie', 'lateral-lunge': 'knie', 'goblet-squat': 'knie',
  press: 'druck-v', 'half-kneeling-press': 'druck-v', 'floor-press': 'druck-h',
  row: 'zug', 'overhead-carry': 'tragen', getup: 'rumpf', armbar: 'rumpf',
};

/** Arbeitssätze je Muster in einer Kraft-Woche (Leiter = 1 Satz je Leiter, EMOM-Minute = 1/2 Satz). */
function kraftPatterns(week) {
  const n = {};
  for (const w of PROGRAM.kraft.workouts) {
    for (const s of W.buildSteps(W.forWeek(w, week)).steps) {
      if (s.kind !== 'work' || s.section !== 'Training' || s.side === 'rechts') continue;
      const p = PATTERN[s.ex];
      assert.ok(p, `Muster fehlt für ${s.ex}`);
      n[p] = (n[p] ?? 0) + (s.rungs ? 1 / s.rungs.length : s.emom ? 0.5 : 1);
    }
  }
  return n;
}

test('Kraft-Plan: alle Muster vertreten, Ziehen und Drücken im Gleichgewicht', () => {
  S.replaceAll(state());
  for (const week of [1, 6]) {
    const n = kraftPatterns(week);
    for (const p of ['huefte', 'knie', 'druck-v', 'druck-h', 'zug', 'tragen', 'rumpf']) assert.ok(n[p] > 0, `Woche ${week}: ${p} fehlt (${JSON.stringify(n)})`);
    assert.ok(n.zug >= 5, `Woche ${week}: zu wenig Ziehen ${n.zug}`);
    assert.ok(n.knie >= 5, `Woche ${week}: zu wenig Kniebeuge ${n.knie}`);
    assert.ok(n.zug >= (n['druck-v'] + n['druck-h']) * 0.7, `Woche ${week}: Ziehen ${n.zug} vs. Drücken ${n['druck-v'] + n['druck-h']}`);
  }
});

test('Kraft-Plan: keine Einheit dauert länger als vorher (Woche 1, Startstand)', () => {
  S.replaceAll(state({ experience: 'viel' }));
  const before = { a: 15 * 60 + 21, b: 15 * 60 + 9, c: 17 * 60 + 16 }; // Haupttraining vor der Umstellung
  for (const w of PROGRAM.kraft.workouts) {
    const t = W.estimateParts(W.forWeek(w, 1)).Training;
    assert.ok(t <= before[w.id], `Kraft ${w.id}: ${t} s > ${before[w.id]} s`);
  }
});

test('Tragen: 30 → 45 → 60 s, dann schwerer und wieder 30 s', () => {
  S.replaceAll(state({}, { 'suitcase-carry': { weight: 16 } }));
  const block = PROGRAM.kondition.workouts[1].blocks.find((b) => b.ex === 'suitcase-carry');
  assert.equal(W.secondsFor(block), 30);
  const step = (full = 4, done = 4) => {
    const [sg] = W.holdSuggestions([{ block, weight: S.exState('suitcase-carry').weight, done, full, planned: 4 }]);
    const s = S.exState('suitcase-carry');
    s.secs = sg.next.value; s.weight = sg.next.weight; s.holdFails = sg.fails;
    return sg;
  };
  assert.equal(step().next.value, 45);
  assert.equal(W.secondsFor(block), 45);
  assert.equal(step().next.value, 60);
  const up = step();
  assert.equal(up.next.weight, 20, up.text);
  assert.equal(up.next.value, 30);
  // Zeitschritte stehen auch in den Trainer-Schritten
  S.exState('suitcase-carry').secs = 45;
  const st = W.buildSteps(W.forWeek(PROGRAM.kondition.workouts[1], 1)).steps.find((s) => s.ex === 'suitcase-carry' && s.kind === 'work');
  assert.equal(st.seconds, 45);
  assert.equal(st.hold, true);
});

test('Tragen: vorzeitig abgesetzt zählt als Fehlversuch, zweimal → kürzer; ausgelassen → bleibt', () => {
  S.replaceAll(state({}, { 'suitcase-carry': { weight: 16, secs: 45 } }));
  const block = PROGRAM.kondition.workouts[1].blocks.find((b) => b.ex === 'suitcase-carry');
  const run = (full, done) => {
    const [sg] = W.holdSuggestions([{ block, weight: 16, done, full, planned: 4 }]);
    S.exState('suitcase-carry').holdFails = sg.fails;
    S.exState('suitcase-carry').secs = sg.next.value;
    return sg;
  };
  let sg = run(3, 3);
  assert.equal(sg.next.value, 45, sg.text); // ausgelassen, Rest voll: bleibt
  assert.equal(sg.neg, false);
  sg = run(3, 4);
  assert.equal(sg.next.value, 45);
  assert.equal(sg.fails, 1);
  sg = run(2, 4);
  assert.equal(sg.next.value, 30, sg.text);
  assert.equal(sg.fails, 0);
});

test('Halten ohne Gewicht: Dead Bug im Körpergewicht-Plan steigt in 5-s-Schritten bis 45 s', () => {
  S.replaceAll(state({}, {}));
  const block = PROGRAM.koerpergewicht.workouts[0].blocks.find((b) => b.ex === 'dead-bug-bw');
  let secs = [];
  for (let i = 0; i < 5; i++) {
    const [sg] = W.holdSuggestions([{ block, weight: 0, done: 2, full: 2, planned: 2 }]);
    S.exState('dead-bug-bw').secs = sg.next.value;
    secs.push(sg.next.value);
    assert.equal(sg.next.weight, 0);
  }
  assert.deepEqual(secs, [35, 40, 45, 45, 45]);
});

test('Tabata: höchstens mittlere Stufe ohne Tempo, Kettlebell eine leichter als in den Sätzen', () => {
  S.replaceAll(state({}, { squat: { level: 3 }, swing: { weight: 20 }, 'goblet-squat': { weight: 12 }, 'high-pull': { weight: 16 } }));
  assert.equal(W.intervalLevel('squat'), 1);
  const steps = W.buildSteps(W.forWeek(PROGRAM.koerpergewicht.workouts[2], 1)).steps.filter((s) => s.interval);
  for (const s of steps.filter((x) => x.ex === 'squat')) {
    assert.equal(s.level, 1);
    assert.ok(!EX.squat.levels[s.level].secPerRep);
  }
  const kb = W.buildSteps(W.forWeek(PROGRAM.kondition.workouts[1], 1)).steps.filter((s) => s.interval);
  assert.equal(kb.find((s) => s.ex === 'swing').weight, 16);
  assert.equal(kb.find((s) => s.ex === 'goblet-squat').weight, 12); // keine leichtere: dieselbe
  assert.equal(kb.find((s) => s.ex === 'high-pull').weight, 12);
});

test('Entlastungswoche im Körpergewicht-Plan: rund ein Drittel weniger, Kurzfassung nie länger', () => {
  const top = {};
  for (const [id, e] of Object.entries(EX)) if (e.levels) top[id] = { level: e.levels.length - 1, reps: 99, ladders: 99 };
  for (const ex of [{}, top]) {
    S.replaceAll(state({}, structuredClone(ex)));
    for (const w of PROGRAM.koerpergewicht.workouts) {
      const f = W.forWeek(w, 1);
      const normal = W.estimateParts(f).Training;
      const deload = W.estimateParts(W.adjustWorkout(f, { deload: true })).Training;
      const short = W.estimateParts(W.adjustWorkout(f, { short: true })).Training;
      const r = deload / normal;
      assert.ok(r >= 0.55 && r <= 0.75, `${w.id}: Entlastung ${deload} / ${normal} = ${r.toFixed(2)}`);
      assert.ok(short < normal, `${w.id}: Kurzfassung ${short} ≥ ${normal}`);
    }
  }
});

test('Empfehlung nach Planende: Kraft und Kondition ohne Endlosschleife', () => {
  const done = (ids) => Object.fromEntries(ids.map((id) => [id, { done: 99, startedAt: '2026-01-01T00:00:00.000Z' }]));
  S.replaceAll(state({ goals: ['kraft'] }, {}, { progress: done(['kraft']) }));
  assert.equal(stats.recommend('kraft'), 'kondition');
  S.replaceAll(state({ goals: ['kraft'] }, {}, { progress: done(['kraft', 'kondition']) }));
  assert.equal(stats.recommend('kraft'), 'kraft');
  assert.equal(stats.recommend('kondition'), 'kraft');
  S.replaceAll(state({ goals: ['kondition'] }, {}, { progress: done(['kraft', 'kondition']) }));
  assert.equal(stats.recommend('kondition'), 'kondition');
  assert.equal(stats.recommend('kraft'), 'kondition');
  // Texte: Pilates verspricht keine höheren Stufen für Hundert und Unterarmstütz
  assert.doesNotMatch(stats.REASON_AGAIN.pilates, /höheren Stufen/);
  for (const id of ['kraft', 'kondition', 'koerpergewicht', 'pilates']) assert.ok(stats.REASON_AGAIN[id]);
});
