// Mein Equipment wirkt: Ohne Rucksack bzw. Bank ersetzt der Trainer Stufen und Übungen, ohne Matte und Handtuch
// gibt es einen Hinweis. Ohne Abhängigkeiten: node --test tests/equipment.test.mjs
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
const { EX, EQUIP, GEAR } = await import('../data/exercises.js');
const { PROGRAMS, PROGRAM } = await import('../data/programs.js');

const ALL = EQUIP.map((e) => e.id);
const subsets = (list) => list.reduce((acc, x) => acc.flatMap((s) => [s, [...s, x]]), [[]]);
// equipKnown: Stand kennt schon alles Equipment, die Liste equip gilt genau so (keine Ergänzung neuer Teile)
const state = (profile = {}, ex = {}) => ({ version: 1, profile: { onboarded: true, bells: [8, 12, 16, 20, 24], days: [1, 3, 5], ...('equip' in profile ? { equipKnown: ALL } : {}), ...profile }, ex, history: [], progress: {} });

/** Gespeicherte Stufen: Start, Mitte, oben (je Stufen-Übung). */
function levels(kind) {
  const ex = {};
  for (const [id, e] of Object.entries(EX)) {
    if (!e.levels) continue;
    const n = e.levels.length;
    ex[id] = { level: kind === 'oben' ? n - 1 : kind === 'mitte' ? Math.floor(n / 2) : e.start ?? 0, reps: 99, ladders: 99 };
  }
  return ex;
}

test('alle Kombinationen Equipment × Plan × Woche × Stufen: keine Übung setzt fehlendes Equipment voraus', () => {
  let checked = 0;
  for (const equip of subsets(ALL)) {
    for (const gear of [[], GEAR.map((g) => g.id)]) {
      for (const kind of ['start', 'mitte', 'oben']) {
        S.replaceAll(state({ equip, gear }, levels(kind)));
        for (const p of PROGRAMS) {
          const weeks = p.weeks ? Array.from({ length: p.weeks }, (_, i) => i + 1) : [1];
          for (const wk of weeks) {
            for (const w of p.workouts) {
              const base = W.forWeek(w, wk);
              for (const mode of [{}, { short: true }, { deload: true }]) {
                const { steps } = W.buildSteps(W.adjustWorkout(base, mode));
                for (const s of steps) {
                  if (s.kind !== 'work') continue;
                  const e = EX[s.ex];
                  const where = `${p.id} ${w.id} W${wk} ${kind} [${equip}] [${gear}] ${s.ex}`;
                  assert.ok(W.equipOk(e.needs, equip), `Übung braucht fehlendes Equipment: ${where}`);
                  if (e.gear) assert.ok(gear.includes(e.gear), `Hilfsmittel fehlt: ${where}`);
                  if (e.levels && s.level !== null && s.level !== undefined) {
                    assert.ok(W.equipOk(e.levels[s.level].needs, equip), `Stufe ${s.level + 1} braucht fehlendes Equipment: ${where}`);
                  }
                  checked++;
                }
              }
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 10000, `nur ${checked} Schritte geprüft`);
});

test('Bestandsnutzer ohne Feld equip: alles vorhanden, Pläne unverändert', () => {
  const st = state({ gear: GEAR.map((g) => g.id) }, levels('oben'));
  delete st.profile.equip;
  S.replaceAll(st);
  assert.deepEqual(S.get().profile.equip, ALL);
  for (const p of PROGRAMS) for (const w of p.workouts) {
    const f = W.forWeek(w, 1);
    assert.ok(f.blocks.every((b) => !b.swap && !b.swaps && !(b.items ?? []).some((it) => it.swap)), `${p.id} ${w.id}`);
  }
  assert.equal(W.levelOf('squat'), 3);
  assert.equal(W.levelNote('squat'), null);
});

test('ohne Rucksack: Rucksack-Stufen fallen auf die beste Stufe ohne Last zurück, mit Hinweis', () => {
  S.replaceAll(state({ equip: ['mat', 'bench', 'towel'] }, { squat: { level: 3 }, bridge: { level: 1 }, 'split-squat': { level: 3 }, pushup: { level: 4 }, 'pike-pushup': { level: 1 } }));
  assert.equal(W.levelOf('squat'), 0);
  assert.equal(W.levelOf('bridge'), 0);
  assert.equal(W.levelOf('split-squat'), 2); // Bulgarische Kniebeuge an der Wand (ohne Rucksack)
  assert.equal(W.levelOf('pushup'), 3); // erhöhte Füße gehen auch mit einer Bank bzw. Treppenstufe
  assert.equal(W.levelOf('pike-pushup'), 1);
  assert.equal(W.levelNote('squat'), 'ohne Rucksack: statt Stufe 4');
  // gespeicherte Stufe bleibt erhalten
  assert.equal(S.exState('squat').level, 3);
  // ohne Rucksack und ohne Bank: auch die erhöhten Füße fallen weg
  S.update((s) => (s.profile.equip = ['mat']));
  assert.equal(W.levelOf('pushup'), 2);
  assert.equal(W.levelOf('pike-pushup'), 0);
});

test('Steigerung springt nicht auf eine Rucksack-Stufe, Rückstufung auch nicht', () => {
  S.replaceAll(state({ equip: ['mat'] }, {}));
  const run = (ex, level, reps, done, rating = 'gut', fails = 0, target = reps[1]) => {
    S.exState(ex).fails = fails;
    const block = { type: 'sets', ex, sets: 3, reps };
    return W.suggestions([{ block, weight: 0, level, target, done, targets: [target, target, target], rating }])[0];
  };
  // Beckenheben: Stufe 1 oben → Stufe 3 (einbeinig), nicht Stufe 2 mit Rucksack
  let sg = run('bridge', 0, [10, 15], [15, 15, 15]);
  assert.equal(sg.next.level, 2, sg.text);
  // Kniebeuge: höhere Stufen brauchen alle den Rucksack → Variante statt Rucksack-Stufe
  sg = run('squat', 0, [10, 20], [20, 20, 20]);
  assert.equal(sg.next.level, 0, sg.text);
  assert.match(sg.text, /ohne Rucksack/);
  // Liegestütz ohne Rucksack und Bank: Stufe 3 → Archer (Stufe 6)
  sg = run('pushup', 2, [5, 12], [12, 12, 12]);
  assert.equal(sg.next.level, 5, sg.text);
  // Rückstufung von Stufe 3 (einbeinig) → Stufe 1, nicht Stufe 2 mit Rucksack
  sg = run('bridge', 2, [10, 15], [5, 5, 5], 'schwer', 1, 10);
  assert.equal(sg.next.level, 0, sg.text);
  // mit Rucksack wie bisher die nächste Stufe
  S.update((s) => (s.profile.equip = ALL));
  sg = run('bridge', 0, [10, 15], [15, 15, 15]);
  assert.equal(sg.next.level, 1, sg.text);
});

test('ohne Rucksack und ohne Tisch: Rudern wird Y-T-W (eigene Wiederholungen), sichtbar in Plan und Trainer', () => {
  S.replaceAll(state({ equip: ['mat', 'bench', 'towel'] }, {}));
  const kg = PROGRAM.koerpergewicht;
  const a = W.forWeek(kg.workouts[0], 1);
  const pair = a.blocks.find((b) => b.type === 'pair');
  const row = pair.items[1];
  assert.equal(row.ex, 'ytw');
  assert.deepEqual(row.reps, [4, 8]);
  assert.equal(row.swap, 'ohne Rucksack: statt Rudern mit Rucksack');
  assert.equal(W.equipNote(pair, 'ytw'), 'ohne Rucksack: statt Rudern mit Rucksack');
  const step = W.buildSteps(a).steps.find((s) => s.kind === 'work' && s.ex === 'ytw');
  assert.equal(step.equip, 'ohne Rucksack: statt Rudern mit Rucksack');
  // Leiter in Einheit C ebenfalls
  const c = W.forWeek(kg.workouts[2], 1);
  assert.ok(c.blocks.some((b) => b.type === 'ladder' && b.ex === 'ytw' && b.swap));
  assert.ok(!JSON.stringify(c.blocks).includes('"backpack-row"'));
});

test('ohne Bank: Bulgarische Kniebeuge mit Kettlebell wird Ausfallschritt rückwärts', () => {
  S.replaceAll(state({ equip: ['mat', 'pack', 'towel'] }, {}));
  const c = W.forWeek(PROGRAM.aufbau.workouts[2], 1);
  const b = c.blocks.find((x) => x.swap);
  assert.equal(b.ex, 'reverse-lunge');
  assert.equal(b.swap, 'ohne Bank: statt Bulgarische Kniebeuge');
  assert.ok(!c.blocks.some((x) => x.ex === 'bulgarian-split-squat'));
  // Bulgarische Kniebeuge im Körpergewicht-Plan steht an der Wand: geht auch ohne Bank
  S.replaceAll(state({ equip: ['mat', 'pack', 'towel'] }, { 'split-squat': { level: 2 } }));
  assert.equal(W.levelOf('split-squat'), 2);
});

test('Ersatz übersteht Kurzfassung und Entlastungswoche, Trainer-Schritte tragen den Hinweis', () => {
  S.replaceAll(state({ equip: [] }, { squat: { level: 2 } }));
  const a = W.forWeek(PROGRAM.koerpergewicht.workouts[0], 1);
  for (const mode of [{ short: true }, { deload: true }]) {
    const { steps } = W.buildSteps(W.adjustWorkout(a, mode));
    const sq = steps.find((s) => s.kind === 'work' && s.ex === 'squat' && s.section === 'Training');
    assert.equal(sq.level, 0);
    assert.equal(sq.equip, 'ohne Rucksack: statt Stufe 3');
  }
  // Aufwärmen (feste Stufe ohne Rucksack): kein Hinweis
  const warm = W.buildSteps(a).steps.find((s) => s.kind === 'work' && s.ex === 'squat' && s.section === 'Aufwärmen');
  assert.equal(warm.equip, undefined);
});

test('ohne Matte bzw. Handtuch: nur Hinweis, kein Ersatz', () => {
  S.replaceAll(state({ equip: ['pack', 'bench'] }, { 'split-squat': { level: 4 } }));
  assert.equal(W.levelOf('split-squat'), 4); // Skater Squat bleibt
  assert.deepEqual(W.softHints('split-squat', 4), [EQUIP.find((e) => e.id === 'towel').soft]);
  assert.match(W.softHints('pushup', 2)[0], /Teppich oder gefaltete Decke/);
  assert.match(W.softHints('pi-bridge')[0], /weiche Unterlage/);
  assert.deepEqual(W.softHints('swing'), []);
  S.update((s) => (s.profile.equip = ALL));
  assert.deepEqual(W.softHints('split-squat', 4), []);
  assert.deepEqual(W.softHints('pushup', 2), []);
});

test('Aufwärmsatz und Tabata nehmen ebenfalls nur Stufen ohne fehlendes Equipment', () => {
  S.replaceAll(state({ equip: ['mat'] }, { bridge: { level: 2 }, squat: { level: 3 }, 'split-squat': { level: 4 } }));
  const b = W.forWeek(PROGRAM.koerpergewicht.workouts[1], 1);
  const ws = W.warmupSet(b); // erste Hauptübung: Split Squat Stufe 5 → Aufwärmsatz Stufe 3 (Wand), nicht Stufe 4 mit Rucksack
  assert.equal(ws.level, 2);
  assert.equal(W.intervalLevel('squat'), 0);
});
