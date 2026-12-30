// Regressionstests: Seitenangaben (left) bei einseitigen Übungen, Spiegeln links ↔ rechts und
// Zeitübungen in zwei Richtungen (turns: Halo, Around the World, Armkreisen).
// Ohne Abhängigkeiten: node --test tests/seiten.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { EXERCISES, EX } = await import('../data/exercises.js');
const P = await import('../data/programs.js');
const W = await import('../js/workout.js');

// alle Blöcke aller Pläne samt Aufwärmen und Cool-down
const allBlocks = () => {
  const out = [...P.WARMUP, ...P.COOLDOWN, ...P.WARMUP_BW, ...P.COOLDOWN_BW, ...P.WARMUP_PI, ...P.COOLDOWN_PI];
  for (const p of P.PROGRAMS) for (const w of p.workouts ?? p.units ?? []) out.push(...(w.blocks ?? []));
  return out;
};

test('jede einseitige Übung sagt, was links heißt (Stufen eingeschlossen)', () => {
  for (const e of EXERCISES) {
    const lv = e.levels ? e.levels.map((_, i) => W.exAt(e.id, i)) : [e];
    for (const x of lv) {
      if (!x.unilateral) continue;
      // Übungen im ständigen Wechsel (jede Wiederholung die andere Seite) brauchen keine Startseite
      if (/[Aa]bwechselnd|im Wechsel|mit dem anderen Bein wiederholen|mit der anderen Seite wiederholen/.test(`${x.hint ?? ''} ${x.steps.join(' ')}`)) continue;
      assert.ok(x.left, `${e.id}${e.levels ? ` (${x.name})` : ''}: left fehlt`);
    }
  }
});

test('Zeitübungen mit Seiten haben immer eine Seitenangabe', () => {
  for (const b of allBlocks()) {
    if (b.type === 'timed' && b.sides) assert.ok(EX[b.ex].left, `${b.ex}: sides ohne left`);
  }
});

test('Spiegeln: links ↔ rechts, zweimal gespiegelt wieder gleich, kein „rechter Winkel“', () => {
  assert.equal(W.mirrorSide('Das linke Knie, der rechte Fuß, nach links, Linke Hand, im linken Arm'),
    'Das rechte Knie, der linke Fuß, nach rechts, Rechte Hand, im rechten Arm');
  for (const e of EXERCISES) {
    for (const x of [e, ...(e.levels ?? [])]) {
      if (!x.left) continue;
      assert.ok(/link/i.test(x.left), `${e.id}: left nennt keine linke Seite`);
      assert.doesNotMatch(x.left, /Winkel|rechtwinklig/, `${e.id}: left darf keinen Winkel nennen (würde gespiegelt)`);
      const r = W.mirrorSide(x.left);
      assert.notEqual(r, x.left);
      assert.equal(W.mirrorSide(r), x.left);
    }
  }
  assert.equal(W.sideText(EX['hip-flexor-stretch'], 'rechts').includes('rechte Knie'), true);
  assert.equal(W.sideText(EX['hip-flexor-stretch'], null), '');
});

test('Halo & Co.: Zeit halbiert, erst die eine, nach 5 s Wechsel die andere Richtung', () => {
  const { steps } = W.buildSteps({ blocks: P.WARMUP.map((b) => ({ ...b, section: 'Aufwärmen' })) });
  const i = steps.findIndex((s) => s.ex === 'halo');
  assert.deepEqual([steps[i].dir, steps[i].seconds], [0, 15]);
  assert.ok(steps[i + 1].prep && steps[i + 1].turn);
  assert.equal(steps[i + 1].seconds, W.REST.turn);
  assert.equal(W.REST.turn, 5);
  assert.deepEqual([steps[i + 2].ex, steps[i + 2].dir, steps[i + 2].seconds], ['halo', 1, 15]);
  for (const b of allBlocks()) {
    if (b.turns) assert.equal(EX[b.ex].turns?.length, 2, `${b.ex}: turns am Block, aber nicht an der Übung`);
    if (b.type === 'timed') assert.doesNotMatch(b.note ?? '', /Richtung/, `${b.ex}: Richtungswechsel über turns statt Notiz`);
  }
});
