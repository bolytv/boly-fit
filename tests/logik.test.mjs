// Regressionstests für die Trainingslogik (js/workout.js), ohne Abhängigkeiten.
// Ausführen im Repo-Root: node tests/logik.test.mjs
// Nicht Teil der App (nicht im Precache von sw.js).
import assert from 'node:assert/strict';

// localStorage-Ersatz für js/store.js (vor dem Import setzen)
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const W = await import('../js/workout.js');
const S = await import('../js/store.js');
const { EX, GEAR } = await import('../data/exercises.js');
const { PROGRAMS } = await import('../data/programs.js');

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n').join('\n     ')}`); }
}

/** Zustand zurücksetzen; lv: Stufe für alle Stufen-Übungen (begrenzt auf die höchste), top: Ziele am oberen Ende. */
function setup({ lv = null, top = false, gear = [] } = {}) {
  S.resetAll();
  const st = S.get();
  st.profile.bells = [8, 12, 16, 20, 24];
  st.profile.gear = gear;
  for (const id of Object.keys(EX)) {
    const ex = EX[id];
    const s = S.exState(id);
    if (ex.levels && lv !== null) s.level = Math.min(lv, ex.levels.length - 1);
    if (top) { s.reps = 99; s.emom = 99; s.ladders = 99; }
  }
}

// ---------- 1. Seitengleichheit ----------

const MODES = [{}, { short: true }, { deload: true }, { short: true, deload: true }];
const maxLevels = Math.max(...Object.values(EX).map((e) => e.levels?.length ?? 1));
const gearAll = (GEAR ?? []).map((g) => g.id ?? g);

/** Prüft eine Schrittfolge: je Block und Übung gleich viel Zeit links wie rechts; einseitige Schritte haben Seite oder „pro Seite“. */
function checkSides(steps, where) {
  const secs = new Map();
  for (const s of steps) {
    if (s.kind !== 'work') continue;
    const uni = W.exAt(s.ex, s.level ?? null)?.unilateral;
    if (s.side) {
      const k = `${s.bi}|${s.ex}`;
      const v = secs.get(k) ?? { links: 0, rechts: 0 };
      v[s.side] += s.seconds;
      secs.set(k, v);
    } else if (uni && s.mode === 'reps') {
      assert.ok(s.perSide, `${where}: ${s.ex} einseitig ohne „pro Seite“`);
    } else if (uni && (s.interval || s.emom)) {
      assert.fail(`${where}: ${s.ex} einseitig im ${s.interval ? 'Intervall' : 'EMOM'} ohne Seite`);
    }
  }
  for (const [k, v] of secs) assert.equal(v.links, v.rechts, `${where}: ${k} links ${v.links} s, rechts ${v.rechts} s`);
}

test('Kondition B, Tabata 2: High Pull und Ausfallschritt je Seite gleich (normal, kurz, Entlastung)', () => {
  setup();
  const p = PROGRAMS.find((x) => x.id === 'kondition');
  const base = W.forWeek(p.workouts.find((w) => w.id === 'b'), 1);
  for (const mode of MODES) {
    const { steps } = W.buildSteps(W.adjustWorkout(base, mode));
    const hp = steps.filter((s) => s.ex === 'high-pull' && s.side);
    assert.ok(hp.length > 0, `${JSON.stringify(mode)}: kein High Pull`);
    checkSides(steps, `kondition/b ${JSON.stringify(mode)}`);
  }
});

test('Seitengleichheit: alle Pläne × Wochen × Stufen × normal/kurz/Entlastung × Hilfsmittel', () => {
  let n = 0;
  for (const p of PROGRAMS) {
    for (const w of p.workouts) {
      for (let week = 1; week <= (p.weeks || 1); week++) {
        for (let lv = -1; lv < maxLevels; lv++) {
          for (const top of [false, true]) {
            for (const gear of [[], gearAll]) {
              setup({ lv: lv < 0 ? null : lv, top, gear });
              const base = W.forWeek(w, week);
              for (const mode of MODES) {
                const { steps } = W.buildSteps(W.adjustWorkout(base, mode));
                checkSides(steps, `${p.id}/${w.id} Woche ${week} Stufe ${lv + 1} ${top ? 'oben ' : ''}${JSON.stringify(mode)}`);
                n++;
              }
            }
          }
        }
      }
    }
  }
  assert.ok(n > 100, `zu wenige Kombinationen geprüft (${n})`);
});

test('Intervall mit einseitiger Übung: Kürzung nur in Doppel-Durchgängen', () => {
  setup();
  const b = { type: 'interval', name: 'T', work: 20, rest: 10, rounds: 8, exercises: ['high-pull', 'reverse-lunge'] };
  const wo = { blocks: [b, { type: 'sets', ex: 'swing', sets: 3, reps: [10, 15] }] };
  for (const mode of MODES) {
    const r = W.adjustWorkout(wo, mode).blocks.find((x) => x.type === 'interval').rounds;
    assert.equal(r % 4, 0, `${JSON.stringify(mode)}: ${r} Runden`);
  }
  // Beidseitig: weiter in einfachen Durchgängen (8 → 6)
  const bi = { ...b, exercises: ['swing', 'goblet-squat'] };
  assert.equal(W.adjustWorkout({ blocks: [bi, wo.blocks[1]] }, { short: true }).blocks[0].rounds, 6);
});

// ---------- 2. Steigerung nur bei geschafften Vorgaben ----------

const kgC = PROGRAMS.find((x) => x.id === 'koerpergewicht').workouts.find((w) => w.id === 'c');
const pushLadder = kgC.blocks.find((b) => b.type === 'ladder' && b.ex === 'pushup');

/** Ergebnis wie aus collectResults (js/player.js): je Sprosse done und Ziel (= Sprosse). */
function ladderResult(doneOf, { withTargets = true, rating = 'gut' } = {}) {
  const { steps } = W.buildSteps(kgC);
  const rs = steps.filter((s) => s.kind === 'work' && s.ladder && s.ex === 'pushup');
  return {
    block: pushLadder, ex: 'pushup', weight: 0, level: W.levelOf('pushup'), target: W.targetFor(pushLadder),
    done: rs.map((s, i) => doneOf(s.reps, i)), targets: withTargets ? rs.map((s) => s.reps) : undefined, rating, incomplete: false,
  };
}

test('Körpergewicht C: 9 Liegestütz-Sprossen mit 0 Wdh. + „gut“ → keine vierte Leiter', () => {
  setup();
  const r = ladderResult(() => 0);
  assert.equal(r.done.length, 9);
  for (const withTargets of [true, false]) {
    const [sg] = W.suggestions([{ ...r, targets: withTargets ? r.targets : undefined }]);
    assert.equal(sg.cur.value, 3);
    assert.equal(sg.next.value, 3, `Empfehlung ${sg.next.value} Leitern: ${sg.text}`);
    assert.equal(sg.neg, true);
  }
});

test('Leiter: eine Sprosse verfehlt → keine Steigerung; alle geschafft → +1 Leiter', () => {
  setup();
  const miss = W.suggestions([ladderResult((reps, i) => (i === 5 ? reps - 1 : reps))])[0];
  assert.equal(miss.next.value, 3, miss.text);
  for (const withTargets of [true, false]) {
    const hit = W.suggestions([ladderResult((reps) => reps, { withTargets })])[0];
    assert.equal(hit.next.value, 4, hit.text);
  }
});

test('Sätze: Wiederholungen verfehlt → keine Steigerung, geschafft → Steigerung', () => {
  setup();
  const block = { type: 'sets', ex: 'goblet-squat', sets: 3, reps: [8, 12] };
  const t = W.targetFor(block);
  const base = { block, ex: block.ex, weight: 12, target: t, rating: 'gut', incomplete: false };
  const miss = W.suggestions([{ ...base, done: [t, t, t - 2], targets: [t, t, t] }])[0];
  assert.equal(miss.next.value, t, miss.text);
  const zero = W.suggestions([{ ...base, done: [0, 0, 0], targets: [t, t, t] }])[0];
  assert.equal(zero.next.value, t, zero.text);
  const hit = W.suggestions([{ ...base, done: [t, t, t], targets: [t, t, t] }])[0];
  assert.equal(hit.next.value, t + 1, hit.text);
});

test('EMOM: Wiederholungen verfehlt → keine Steigerung', () => {
  setup();
  const block = { type: 'emom', ex: 'swing', minutes: 8, reps: [10, 15] };
  const t = W.targetFor(block);
  const base = { block, ex: block.ex, weight: 16, target: t, rating: 'gut', incomplete: false };
  const miss = W.suggestions([{ ...base, done: Array(8).fill(t).map((d, i) => (i === 7 ? 0 : d)), targets: Array(8).fill(t) }])[0];
  assert.equal(miss.next.value, t, miss.text);
  const hit = W.suggestions([{ ...base, done: Array(8).fill(t), targets: Array(8).fill(t) }])[0];
  assert.equal(hit.next.value, t + 1, hit.text);
});

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
